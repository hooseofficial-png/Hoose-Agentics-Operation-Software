// ลิงก์เชิญและรหัสเข้าร่วม · GET ?code= ดูว่าเป็นของใครและได้สิทธิ์อะไร · POST เข้าร่วม
// ยังไม่ล็อกอิน: จำรหัสไว้ใน cookie 1 ชั่วโมง เข้าสู่ระบบหรือสมัครเสร็จแล้วกลับมาหน้าเชิญเอง
import { cookies } from 'next/headers';
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { limit } from '@/server/src/account';
import { joinSpace } from '@/server/src/state';
import { peek } from '@/server/src/members';
const tidy = (v: unknown) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
const forget = async () => { (await cookies()).delete('eco_join'); };
export const GET = (req: Request) => run(async () => {
  const code = tidy(new URL(req.url).searchParams.get('code')), g = await guard(req);
  if (g.res) { if (code.length >= 6) (await cookies()).set('eco_join', code, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 3600 }); return g.res; }
  await forget(); await limit(db, 'peek', g.user.id, 20, 600, 'เปิดลิงก์เชิญถี่เกินไป รอ 10 นาทีแล้วลองใหม่'); return json(await peek(db, g.user.id, code));
});
export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const code = tidy((await body(req)).code);
  // นับทุกครั้งที่ลอง ไม่ใช่เฉพาะครั้งที่ถูก กันการเดารหัส
  await limit(db, 'party', g.user.id, 10, 600, 'ลองรหัสถี่เกินไป รอ 10 นาทีแล้วลองใหม่'); const j = await joinSpace(db, g.user.id, code); await forget(); return json({ ok: true, ...j });
});
