// ขอลิงก์ตั้งรหัสใหม่ · ตอบเหมือนกันไม่ว่ามีบัญชีหรือไม่ และส่งอีเมลหลังตอบแล้ว คนอื่นจึงเดาไม่ได้ว่าอีเมลไหนมีบัญชี
import { after } from 'next/server';
import { json, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { sameOrigin, sendReset } from '@/lib/auth';
import { limit, ipOf, okEmail, userByEmail } from '@/server/src/account';
import { mailReady } from '@/server/src/mail';
import { Err } from '@/server/src/space';
export const POST = (req: Request) => run(async () => {
  if (!(await sameOrigin(req))) return json({ error: 'origin', say: 'คำขอไม่ได้มาจากเว็บนี้' }, 403);
  const email = String((await body(req)).email ?? '').trim(); if (!okEmail(email)) throw new Err(400, 'email', 'อีเมลไม่ถูกต้อง');
  if (!mailReady(process.env as any)) throw new Err(503, 'mail_off', 'ระบบส่งอีเมลยังไม่เปิด จึงยังตั้งรหัสใหม่ไม่ได้');
  await limit(db, 'fg_ip', ipOf(req.headers), 10, 3600); await limit(db, 'fg_to', email, 3, 3600, 'ขอลิงก์ให้อีเมลนี้หลายครั้งแล้ว ลองใหม่ในหนึ่งชั่วโมง');
  after(async () => { const u = await userByEmail(db, email); if (u) await sendReset(req, u); });
  return json({ ok: true, say: 'ถ้ามีบัญชีนี้ เราส่งลิงก์ตั้งรหัสใหม่ไปที่อีเมลแล้ว ใช้ได้ 30 นาที' });
});
