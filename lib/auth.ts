// เข้าสู่ระบบด้วยอีเมลและรหัสผ่าน · เก็บรหัสเป็น scrypt · cookie เก็บ token สุ่ม ฐานข้อมูลเก็บแค่ hash
import { randomBytes, scrypt as _scrypt, timingSafeEqual, createHash, randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies, headers } from 'next/headers';
import { db, one } from './db';

const scrypt = promisify(_scrypt) as (p: string, s: Buffer, n: number, o: object) => Promise<Buffer>;
const OPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const COOKIE = 'eco_s';
const DAYS = 30;
const sha = (t: string) => createHash('sha256').update(t).digest('hex');

export async function hashPass(pw: string) { const salt = randomBytes(16); const k = await scrypt(pw, salt, 32, OPT); return 'scrypt$' + salt.toString('base64') + '$' + k.toString('base64'); }
export async function checkPass(pw: string, stored: string) { const [, s, k] = stored.split('$'); const want = Buffer.from(k, 'base64'); const got = await scrypt(pw, Buffer.from(s, 'base64'), want.length, OPT); return timingSafeEqual(want, got); }
export const okEmail = (e: string) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(e);
export const okPass = (p: string) => typeof p === 'string' && p.length >= 8 && p.length <= 200;

export type User = { id: string; email: string; name: string; plan: string; credits_left: number; workspace: string };

export async function startSession(userId: string) {
  const token = randomBytes(32).toString('base64url'), h = await headers();
  await db.query("insert into eco_user_sessions (token_hash, user_id, device, expires_at) values ($1,$2,$3, now() + interval '" + DAYS + " days')", [sha(token), userId, (h.get('user-agent') ?? '').slice(0, 160)]);
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: DAYS * 86400 });
}
export async function endSession() { const c = await cookies(), t = c.get(COOKIE)?.value; if (t) await db.query('delete from eco_user_sessions where token_hash = $1', [sha(t)]); c.delete(COOKIE); }

export async function currentUser(): Promise<User | null> {
  const t = (await cookies()).get(COOKIE)?.value; if (!t) return null;
  const u = await one<User>(`update eco_user_sessions s set seen_at = now() from eco_users u join eco_accounts a on a.id = u.id
    where s.token_hash = $1 and s.expires_at > now() and u.id = s.user_id
    returning u.id, u.email, u.name, a.plan, a.credits_left, (select w.id from eco_workspaces w where w.owner_id = u.id order by created_at limit 1) as workspace`, [sha(t)]);
  return u ?? null;
}

// สมัคร: บัญชี + ผู้ใช้ + Workspace แรก ในครั้งเดียว · อีเมลเจ้าของ (OWNER_EMAIL) ได้ Unlock Premium
export async function signUp(email: string, name: string, pw: string) {
  const id = randomUUID(), owner = (process.env.OWNER_EMAIL ?? '').toLowerCase() === email.toLowerCase(), hash = await hashPass(pw), c = await db.connect();
  try {
    await c.query('begin');
    if ((await c.query('select 1 from eco_users where lower(email) = lower($1)', [email])).rowCount) { await c.query('rollback'); return null; }
    await c.query('insert into eco_accounts (id, plan, credits_left) values ($1, $2, $3)', [id, owner ? 'owner' : 'free', owner ? 0 : 100]);
    await c.query('insert into eco_users (id, email, name, pass_hash) values ($1,$2,$3,$4)', [id, email.toLowerCase(), name.slice(0, 60), hash]);
    const ws = 'ws_' + randomBytes(6).toString('hex');
    await c.query('insert into eco_workspaces (id, name, owner_id) values ($1,$2,$3)', [ws, (name || 'Workspace') .slice(0, 50) + ' Workspace', id]);
    await c.query("insert into eco_members values ($1,$2,'owner')", [ws, id]);
    await c.query('commit'); return id;
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}

// ล็อกอิน: ผิด 5 ครั้งล็อก 15 นาที
export async function logIn(email: string, pw: string): Promise<'ok' | 'bad' | 'locked'> {
  const u = await one<{ id: string; pass_hash: string; locked: boolean }>('select id, pass_hash, coalesce(locked_until > now(), false) as locked from eco_users where lower(email) = lower($1)', [email]);
  if (!u) { await hashPass(pw); return 'bad'; }
  if (u.locked) return 'locked';
  if (!(await checkPass(pw, u.pass_hash))) { await db.query("update eco_users set fails = fails + 1, locked_until = case when fails + 1 >= 5 then now() + interval '15 minutes' end where id = $1", [u.id]); return 'bad'; }
  await db.query('update eco_users set fails = 0, locked_until = null where id = $1', [u.id]); await startSession(u.id); return 'ok';
}

// คำขอที่เปลี่ยนข้อมูลต้องมาจากเว็บเราเอง
export async function sameOrigin(req: Request) { const o = req.headers.get('origin'); if (!o) return true; try { return new URL(o).host === new URL(req.url).host || new URL(o).host === req.headers.get('host'); } catch { return false; } }
