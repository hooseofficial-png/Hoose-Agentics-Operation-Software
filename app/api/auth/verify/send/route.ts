// ส่งลิงก์ยืนยันอีเมลอีกครั้ง (ต้องล็อกอิน)
import { json, guard, run } from '@/lib/http';
import { db } from '@/lib/db';
import { sendVerify, session } from '@/lib/auth';
import { limit } from '@/server/src/account';
import { mailReady } from '@/server/src/mail';
import { Err } from '@/server/src/space';
export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true, () => session()); if (g.res) return g.res; if (g.user.verified) throw new Err(409, 'done', 'อีเมลนี้ยืนยันแล้ว');
  if (!mailReady(process.env as any)) throw new Err(503, 'mail_off', 'ระบบส่งอีเมลยังไม่เปิด');
  await limit(db, 'vf', g.user.id, 4, 3600, 'ส่งไปหลายครั้งแล้ว ลองใหม่ในหนึ่งชั่วโมง'); await sendVerify(req, g.user); return json({ ok: true });
});
