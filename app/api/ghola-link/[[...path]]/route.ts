import { json, guard, body, run } from '@/lib/http';
import { seal, open, canSeal } from '@/lib/seal';
import { spaceOr } from '@/server/src/space';
import { db } from '@/lib/db';

export const maxDuration = 60;
export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true);
  if (g.res) return g.res;
  const b = await body(req), ws = await spaceOr(db, g.user.id, b.ws);
  const url = process.env.GHOLA_AGENT_URL;
  if (!url || !/^https:\/\//i.test(url) || !canSeal()) return json({say:'ยังไม่ได้ตั้งค่า GHOLA บนเซิร์ฟเวอร์'},503);
  const check = new URL(req.url).pathname.endsWith('/check');
  let key = b.key;
  if (!check) {
    let data;
    try { data = JSON.parse(open(b.link)); } catch { return json({say:'กรุณาเชื่อมใหม่'},400); }
    if (data.user !== g.user.id || data.ws !== ws.id || data.url !== url) return json({say:'ลิงก์นี้เป็นของบัญชีหรือพื้นที่อื่น'},403);
    key = data.key;
    if (typeof b.input !== 'string' || !b.input.trim() || b.input.length > 4000) return json({say:'ส่งข้อความ 1–4000 ตัวอักษร'},400);
  }
  if (typeof key !== 'string' || !/^hoose_ag_[A-Za-z0-9]{40}$/.test(key)) return json({say:'ต้องใช้ GHOLA Agent key'},400);
  try {
    const res = await fetch(url,{method:check?'GET':'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},
      body:check?undefined:JSON.stringify({input:b.input}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(45000)});
    if (!res.ok) return json({say:'GHOLA ปฏิเสธคำขอ ('+res.status+')'},res.status===429?429:502);
    const data = await res.json();
    if (!check && typeof data.output==='string' && data.output.trim()) return json({output:data.output});
    if (check && typeof data.name==='string' && data.name.trim() && Array.isArray(data.workspace) && data.workspace.includes('run'))
      return json({name:data.name.slice(0,60),link:seal(JSON.stringify({user:g.user.id,ws:ws.id,url,key}))});
    return json({say:'ตรวจสอบสิทธิ์ ws:run และรูปแบบคำตอบ GHOLA'},422);
  } catch { return json({say:'ติดต่อ GHOLA ไม่สำเร็จ ตรวจสอบสถานะก่อนส่งซ้ำ'},502); }
});
