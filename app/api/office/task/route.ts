export const maxDuration = 60;
// สั่งงาน Agent รายตัวหรือทั้งห้อง: Claude ตรวจว่าข้อมูลพอไหมก่อน (1 credit) · พอแล้วเริ่มเองในเพดานที่ยอมรับ · ไม่พอคืนคำถามใน data.ctas แล้วรอ
// 202 = คำสั่งนี้ส่งไปแล้ว รับผลที่ /api/office/status · 409 cap = เกินเพดานที่ยอมรับ
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { sorry } from '@/lib/aierr';
import { task } from '@/server/src/office';
export const POST = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; const b = await body(req), r = await task(db, process.env as any, g.user.id, b, { plan: g.user.plan, credits: g.user.credits_left }); if (!r.r) return json(r.job, 202); return 'reason' in r.r ? sorry(r.r.reason, g.user.trusted) : json({ ...r.job, data: r.r.data }); });
