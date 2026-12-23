// บัญชีของ GHOLA: เข้าสู่ระบบ สมัคร ลืมรหัส ยืนยันอีเมล รับสิทธิ์บัญชีที่ย้ายมา และออก · ฐาน GHOLA เท่านั้น
import { after } from 'next/server';
import { reply, safe, fromSelf, gholaDb, gholaEnv, gholaMail, gholaIn, gholaOut, gholaUser, gholaSite } from '@/lib/ghola';
import { ipOf } from '@/lib/origin';
import { signUp, passIn, limit, mint, verifyBy, resetBy, findUser, claim, okEmail } from '@/server/src/ghola/account';
import { Err } from '@/server/src/ghola/store';
import { sendMail, mailReady } from '@/server/src/mail';
const mail = (req: Request, to: string, kind: 'verify' | 'reset', t: string) => sendMail(gholaMail(), kind === 'verify' ? { brand: 'GHOLA', to, subject: 'ยืนยันอีเมลของคุณกับ GHOLA', lines: ['กดปุ่มด้านล่างเพื่อยืนยันอีเมล', 'ลิงก์นี้ใช้ได้ 24 ชั่วโมง'], button: 'ยืนยันอีเมล', url: gholaSite(req) + '/ghola#verify=' + t } : { brand: 'GHOLA', to, subject: 'ตั้งรหัสผ่าน GHOLA ใหม่', lines: ['มีคำขอตั้งรหัสผ่านใหม่ให้บัญชีนี้', 'ลิงก์นี้ใช้ได้ 30 นาที และใช้ได้ครั้งเดียว'], button: 'ตั้งรหัสผ่านใหม่', url: gholaSite(req) + '/ghola#reset=' + t });
export const GET = () => safe(async () => { const s = (await gholaDb().query('select signup_open from qs_settings')).rows[0]; return reply({ signup: s.signup_open, google: !!(process.env.OAUTH_GHOLA_ID && process.env.OAUTH_GHOLA_SECRET), mail: mailReady(gholaMail()) }); });
export const POST = (req: Request) => safe(async () => {
  await fromSelf(req); const b: any = await req.json().catch(() => ({})) ?? {}, db = gholaDb(), env = gholaEnv(), ip = ipOf(req.headers), email = String(b.email ?? '').trim();
  switch (b.do) {
    case 'in': await limit(db, env, 'in', ip, 40, 900, 'ลองเข้าสู่ระบบถี่เกินไป รอ 15 นาทีแล้วลองใหม่'); await gholaIn(await passIn(db, email, String(b.password ?? ''))); return reply({ ok: true });
    case 'up': { await limit(db, env, 'up', ip, 8, 3600, 'สมัครจากที่นี่หลายครั้งแล้ว ลองใหม่ภายหลัง'); const id = await signUp(db, env, { email, name: String(b.name ?? ''), pw: String(b.password ?? '') }); await gholaIn(id); return reply({ ok: true, mailed: mailReady(gholaMail()) && await mint(db, id, 'verify').then((t) => mail(req, email, 'verify', t)).then(() => true, () => false) }, 201); }
    case 'resend': { const u = await gholaUser(); if (u.verified) throw new Err(409, 'done', 'อีเมลนี้ยืนยันแล้ว'); if (!mailReady(gholaMail())) throw new Err(503, 'mail_off', 'ระบบส่งอีเมลยังไม่เปิด'); await limit(db, env, 'vf', u.id, 4, 3600); await mail(req, u.email, 'verify', await mint(db, u.id, 'verify')); return reply({ ok: true }); }
    case 'forgot': if (!okEmail(email)) throw new Err(400, 'email', 'อีเมลไม่ถูกต้อง'); if (!mailReady(gholaMail())) throw new Err(503, 'mail_off', 'ระบบส่งอีเมลยังไม่เปิด จึงยังตั้งรหัสใหม่ไม่ได้'); await limit(db, env, 'fg', ip, 10, 3600); await limit(db, env, 'ft', email, 3, 3600);
      after(async () => { const u = await findUser(db, email); if (u) await mail(req, u.email, 'reset', await mint(db, u.id, 'reset')).catch(() => {}); }); return reply({ ok: true, say: 'ถ้ามีบัญชีนี้ เราส่งลิงก์ตั้งรหัสใหม่ไปที่อีเมลแล้ว ใช้ได้ 30 นาที' });
    case 'reset': await limit(db, env, 'ln', ip, 30, 3600); await resetBy(db, env, b.token, b.password); return reply({ ok: true });
    case 'verify': await limit(db, env, 'ln', ip, 30, 3600); return reply({ ok: true, ...(await verifyBy(db, env, b.token)) });
    case 'claim': { const u = await gholaUser(); await limit(db, env, 'cl', u.id, 10, 3600); return reply({ ok: true, ...(await claim(db, u.id, b.token)) }); }
    default: throw new Err(400, 'do', 'ไม่รู้จักคำสั่งนี้');
  }
});
export const DELETE = (req: Request) => safe(async () => { await fromSelf(req); await gholaOut(); return reply({ ok: true }); });
