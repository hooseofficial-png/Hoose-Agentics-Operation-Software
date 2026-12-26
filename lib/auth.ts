// เข้าสู่ระบบด้วยอีเมลและรหัสผ่าน · เก็บรหัสเป็น scrypt · cookie เก็บ token สุ่ม ฐานข้อมูลเก็บแค่ hash
import { randomBytes, createHash } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { db, one } from './db';
import { Err } from '@/server/src/space';
import { createUser, passUser, limit, ipOf, okEmail, okPass, makeToken, tidy } from '@/server/src/account';
import { sendMail, mailReady } from '@/server/src/mail';
import { effective } from '@/server/src/owner';
import { accessOf, accessFor, ACCESS_COLS, SORRY, type Access } from '@/server/src/access';

export const COOKIE = 'eco_s';
const DAYS = 30;
const sha = (t: string) => createHash('sha256').update(t).digest('hex');

export type User = { id: string; email: string; name: string; plan: string; credits_left: number; verified: boolean; trusted: boolean };
export type Session = User & { access: Access };

// รายชื่อเชิญใช้กับ QUARK เท่านั้น · GHOLA เปิดแยก (เจ้าของสั่ง 26 ธ.ค. 2026) · ตัดสินจากชื่อ cookie ที่อ่าน จึงเอา token ของ GHOLA มาใส่ใน cookie ของ QUARK ก็เข้าไม่ได้
const invitedOnly = (cookie: string) => cookie === COOKIE;

// ทุกทางเข้า (รหัสผ่าน Google สมัคร) ผ่านที่นี่ · QUARK ปิดอยู่และไม่ได้รับเชิญ = ไม่ได้ session
export async function startSession(userId: string, cookie = COOKIE) {
  if (invitedOnly(cookie) && await accessFor(db, userId) === 'out') throw new Err(403, 'private', SORRY);
  const token = randomBytes(32).toString('base64url'), h = await headers();
  await db.query("insert into eco_user_sessions (token_hash, user_id, device, expires_at) values ($1,$2,$3, now() + interval '" + DAYS + " days')", [sha(token), userId, (h.get('user-agent') ?? '').slice(0, 160)]);
  (await cookies()).set(cookie, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: DAYS * 86400 });
}
export async function endSession(cookie = COOKIE) { const c = await cookies(), t = c.get(cookie)?.value; if (t) await db.query('delete from eco_user_sessions where token_hash = $1', [sha(t)]); c.delete(cookie); }

// ผู้ใช้ที่เข้าใช้ระบบได้จริง · เว็บปิดอยู่: ต้องได้รับเชิญและยืนยันอีเมลแล้ว ไม่งั้นนับว่ายังไม่ล็อกอิน
export async function currentUser(cookie = COOKIE): Promise<User | null> { const s = await session(cookie); return s?.access === 'in' ? s : null; }
// session ดิบ ยังไม่ตรวจสิทธิ์เข้าเว็บ · ใช้ได้เฉพาะหน้า /private และการส่งลิงก์ยืนยันอีเมล
export async function session(cookie = COOKIE): Promise<Session | null> {
  const t = (await cookies()).get(cookie)?.value; if (!t) return null;
  const u = await one<User & { closed: boolean; invited: boolean }>(`update eco_user_sessions s set seen_at = now() from eco_users u join eco_accounts a on a.id = u.id
    where s.token_hash = $1 and s.expires_at > now() and u.id = s.user_id
    returning u.id, u.email, u.name, a.plan, a.credits_left, u.verified_at is not null as verified,
      (u.verified_at is not null or a.plan not in ('free', 'owner') or exists (select 1 from eco_free_grants f where f.account_id = u.id)) as trusted, ${ACCESS_COLS}`, [sha(t)]);
  if (!u) return null;
  const { closed, invited, ...user } = u, access = invitedOnly(cookie) ? accessOf(u) : 'in';
  // สิทธิ์เจ้าของของ QUARK คิดใหม่ทุกคำขอ · session ของแอปอื่น (cookie อื่น) ได้ค่าในฐานตามเดิม
  return cookie === COOKIE ? { ...user, plan: effective(u), access } : { ...user, access };
}

// คำขอที่เปิดค้างนาน (สตรีมสด) ถามซ้ำได้ว่า session นี้ยังอยู่และยังเข้าเว็บได้ · อ่าน cookie ครั้งเดียวตอนเริ่ม
export async function stillIn(userId: string, cookie = COOKIE): Promise<() => Promise<boolean>> {
  const t = (await cookies()).get(cookie)?.value ?? '';
  return async () => !!(await one('select 1 from eco_user_sessions where token_hash = $1 and user_id = $2 and expires_at > now()', [sha(t), userId])) && (!invitedOnly(cookie) || await accessFor(db, userId) === 'in');
}

// เพิ่งเข้าสู่ระบบ (รหัสผ่านหรือ Google) ภายใน 5 นาที · ใช้ยืนยันตัวตนก่อนรีเซ็ตรหัสยาม
export async function isFresh() { const t = (await cookies()).get(COOKIE)?.value; if (!t) return false; return !!(await one("select 1 from eco_user_sessions where token_hash = $1 and created_at > now() - interval '5 minutes'", [sha(t)])); }

// สมัครด้วยอีเมล: จำกัดต่อ IP → สร้างบัญชี → ส่งลิงก์ยืนยัน (ส่งไม่ได้ก็ยังสมัครได้ กดส่งใหม่ในแอป)
// GHOLA เป็นคนละแอป เรียกแบบไม่ส่ง terms: ได้การจำกัดจำนวนครั้ง แต่ไม่ส่งอีเมลในชื่อ QUARK
export async function join(req: Request, b: any, terms?: string): Promise<{ id: string; mailed: boolean }> {
  const email = String(b.email ?? '').trim(), pw = b.password;
  if (!okEmail(email)) throw new Err(400, 'email', 'อีเมลไม่ถูกต้อง'); if (!okPass(pw)) throw new Err(400, 'password', 'รหัสผ่านต้องยาว 8 ถึง 200 ตัว');
  const ip = ipOf(req.headers), say = 'สมัครจากที่นี่หลายครั้งแล้ว ลองใหม่ภายหลัง'; await limit(db, 'up_h', ip, 8, 3600, say); await limit(db, 'up_d', ip, 15, 86400, say);
  const id = await createUser(db, { email, name: String(b.name ?? ''), pw, terms, owner: process.env.OWNER_EMAIL, lab: !terms }); await tidy(db);
  return { id, mailed: !!terms && await sendVerify(req, { id, email }).then(() => true, () => false) };
}
export async function enter(req: Request, b: any) { await limit(db, 'in', ipOf(req.headers), 40, 900, 'ลองเข้าสู่ระบบถี่เกินไป รอ 15 นาทีแล้วลองใหม่'); return passUser(db, String(b.email ?? '').trim(), String(b.password ?? '').slice(0, 200)); }

// ลิงก์ในอีเมลชี้มาที่เว็บจริงเสมอ ไม่เชื่อ host ที่ส่งมากับคำขอ · token อยู่หลัง # จึงไม่ติดไปใน log
const site = (req: Request) => process.env.APP_URL ?? (process.env.VERCEL_ENV === 'production' && process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL ? 'https://' + process.env.VERCEL_URL : new URL(req.url).origin);
export async function sendVerify(req: Request, u: { id: string; email: string }) {
  if (!mailReady(process.env as any)) throw new Err(503, 'mail_off', 'ระบบส่งอีเมลยังไม่เปิด');
  await sendMail(process.env as any, { to: u.email, subject: 'ยืนยันอีเมลของคุณกับ QUARK', lines: ['กดปุ่มด้านล่างเพื่อยืนยันอีเมลและรับ credits ฟรี', 'ลิงก์นี้ใช้ได้ 24 ชั่วโมง'], button: 'ยืนยันอีเมล', url: site(req) + '/verify#' + await makeToken(db, u.id, 'verify') });
}
export async function sendReset(req: Request, u: { id: string; email: string }) {
  await sendMail(process.env as any, { to: u.email, subject: 'ตั้งรหัสผ่าน QUARK ใหม่', lines: ['มีคำขอตั้งรหัสผ่านใหม่ให้บัญชีนี้', 'ลิงก์นี้ใช้ได้ 30 นาที และใช้ได้ครั้งเดียว'], button: 'ตั้งรหัสผ่านใหม่', url: site(req) + '/reset#' + await makeToken(db, u.id, 'reset') });
}

// คำขอที่เปลี่ยนข้อมูลต้องมาจากเว็บเราเอง
export async function sameOrigin(req: Request) { const o = req.headers.get('origin'); if (!o) return true; try { return new URL(o).host === new URL(req.url).host || new URL(o).host === req.headers.get('host'); } catch { return false; } }
