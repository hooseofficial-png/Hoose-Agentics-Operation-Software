// บัญชีผู้ใช้: สมัคร ยืนยันอีเมล ลืมรหัสผ่าน และจำกัดจำนวนครั้ง · ไม่ผูกกับ Next จึงทดสอบกับ Postgres จริงได้ตรงๆ
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { hashPass, checkPass } from '../../lib/pass.ts';
import { Err, type Q } from './space.ts';
import { listed, effective } from './owner.ts';
export const TERMS = '2026-12-24', FREE = 100;
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
export const okEmail = (e: string) => e.length <= 254 && /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(e);
export const okPass = (p: unknown) => typeof p === 'string' && p.length >= 8 && p.length <= 200;

// ---- จำกัดจำนวนครั้ง ----
// IPv6 บ้านหนึ่งหลังเปลี่ยนเลขท้ายได้เรื่อยๆ จึงนับทั้งวง /64
export const ipOf = (h: { get(n: string): string | null }) => { const ip = (h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0] ?? 'local').trim(); return ip.includes(':') && !ip.includes('.') ? ip.split(':').slice(0, 4).join(':') : ip; };
const blind = (kind: string, v: string) => kind + ':' + createHmac('sha256', process.env.TOKEN_KEY ?? 'local').update(v.toLowerCase()).digest('hex').slice(0, 32);
export async function limit(db: Q, kind: string, who: string, max: number, secs: number, say = 'ลองถี่เกินไป รอสักครู่แล้วลองใหม่') {
  if (!(await db.query('select eco_hit($1,$2,$3) as ok', [blind(kind, who), max, secs])).rows[0].ok) throw new Err(429, 'too_many', say);
}

// ---- ค่าที่เจ้าของตั้ง ----
export type Settings = { signup_open: boolean; signup_day_cap: number; private_mode: boolean; legal_name: string; contact_email: string };
export const settings = async (db: Q): Promise<Settings> => (await db.query('select signup_open, signup_day_cap, private_mode, legal_name, contact_email from eco_auth_settings')).rows[0];
export async function saveSettings(db: Q, b: any) {
  const s = { ...(await settings(db)) };
  if (b.open !== undefined) { if (typeof b.open !== 'boolean') throw new Err(400, 'open', 'ค่าเปิดรับสมัครไม่ถูกต้อง'); s.signup_open = b.open; }
  if (b.cap !== undefined) { if (!Number.isInteger(b.cap) || b.cap < 0 || b.cap > 10000) throw new Err(400, 'cap', 'จำนวนต่อวันต้องเป็น 0 ถึง 10,000'); s.signup_day_cap = b.cap; }
  if (b.name !== undefined) { if (typeof b.name !== 'string' || b.name.trim().length > 120) throw new Err(400, 'name', 'ชื่อผู้ให้บริการยาวเกินไป'); s.legal_name = b.name.trim(); }
  if (b.contact !== undefined) { const c = String(b.contact).trim(); if (c && !okEmail(c)) throw new Err(400, 'contact', 'อีเมลติดต่อไม่ถูกต้อง'); s.contact_email = c; }
  await db.query('update eco_auth_settings set signup_open = $1, signup_day_cap = $2, legal_name = $3, contact_email = $4, updated_at = now()', [s.signup_open, s.signup_day_cap, s.legal_name, s.contact_email]); return s;
}
const TODAY = "date_trunc('day', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok'";
export async function overview(db: Q) {
  const n = (await db.query(`select count(*)::int as all, count(*) filter (where created_at >= ${TODAY})::int as today, count(*) filter (where verified_at is not null)::int as verified from eco_users`)).rows[0];
  const recent = (await db.query('select u.email, u.created_at, u.verified_at is not null as verified, a.plan, a.credits_left from eco_users u join eco_accounts a on a.id = u.id order by u.created_at desc limit 10')).rows;
  return { counts: n, recent: recent.map((u: any) => ({ ...u, plan: effective(u) })) };
}

// ---- สมัคร ----
// บัญชี + ผู้ใช้ + Workspace แรก ในครั้งเดียว · credits ฟรีและสิทธิ์เจ้าของให้หลังยืนยันอีเมลเท่านั้น
type New = { email: string; name: string; pw: string; terms?: string; owner?: string; lab?: boolean }; // lab = สมัครจาก GHOLA ซึ่งไม่ใช้รายชื่อเชิญของ QUARK
export async function createUser(pool: Pool, n: New) {
  const id = randomUUID(), email = n.email.toLowerCase(), hash = await hashPass(n.pw), c = await pool.connect();
  try {
    await c.query('begin'); await c.query("select pg_advisory_xact_lock(hashtext('eco_signup'))");
    if ((await c.query('select 1 from eco_users where lower(email) = $1', [email])).rowCount) throw new Err(409, 'exists', 'อีเมลนี้สมัครแล้ว ลองเข้าสู่ระบบ');
    if (!listed(email, n.owner ?? '')) {
      const s = await settings(c);
      if (s.private_mode && !n.lab && !(await c.query('select 1 from eco_access_invites where email = $1', [email])).rowCount) throw new Err(403, 'private', 'ขออภัย อีเมลนี้ยังไม่ได้รับเชิญ ตอนนี้เปิดเฉพาะทีมงานภายใน');
      if (!s.signup_open) throw new Err(403, 'closed', 'ตอนนี้ปิดรับสมัครชั่วคราว');
      if ((await c.query(`select count(*)::int as n from eco_users where created_at >= ${TODAY}`)).rows[0].n >= s.signup_day_cap) throw new Err(429, 'day_cap', 'วันนี้มีคนสมัครเต็มแล้ว ลองใหม่พรุ่งนี้');
    }
    await c.query("insert into eco_accounts (id, plan, credits_left) values ($1, 'free', 0)", [id]);
    await c.query('insert into eco_users (id, email, name, pass_hash, terms_version, terms_at) values ($1,$2,$3,$4,$5, case when $5::text is null then null else now() end)', [id, email, n.name.trim().slice(0, 60), hash, n.terms ?? null]);
    const ws = 'ws_' + randomBytes(6).toString('hex');
    await c.query('insert into eco_workspaces (id, name, owner_id) values ($1,$2,$3)', [ws, (n.name.trim() || 'My').slice(0, 45) + "'s workspace", id]);
    await c.query("insert into eco_members values ($1,$2,'owner')", [ws, id]);
    await c.query('commit'); return id;
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}

// ยืนยันอีเมลแล้ว: ให้ credits ฟรีครั้งเดียวต่ออีเมล (นับ +tag และจุดของ Gmail เป็นคนเดียวกัน) · สิทธิ์เจ้าของไม่เก็บลงฐาน (owner.ts)
export async function verified(pool: Pool, id: string): Promise<{ credits: number }> {
  const c = await pool.connect();
  try {
    await c.query('begin'); const u = (await c.query('select email from eco_users where id = $1 for update', [id])).rows[0]; if (!u) throw new Err(404, 'not_found', 'ไม่พบบัญชีนี้');
    await c.query('update eco_users set verified_at = coalesce(verified_at, now()) where id = $1', [id]);
    let credits = 0;
    if ((await c.query('insert into eco_free_grants (email_key, account_id, credits) values (eco_email_key($1), $2, $3) on conflict do nothing', [u.email, id, FREE])).rowCount) { credits = FREE; await c.query("update eco_accounts set credits_left = credits_left + $2 where id = $1", [id, FREE]); }
    await c.query('commit'); return { credits };
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}

// ---- เข้าสู่ระบบด้วย Google ----
// อีเมลมาจาก Google ที่ยืนยันแล้ว · ถ้าบัญชีเดิมไม่เคยยืนยัน คนตั้งรหัสอาจไม่ใช่เจ้าของอีเมล จึงยกเลิกรหัสและ session เก่าก่อนให้เข้า
export async function googleUser(pool: Pool, g: { email: string; name: string }, owner?: string, lab = false): Promise<{ id: string; fresh: boolean; reclaimed: boolean }> {
  let u = (await pool.query('select id, verified_at from eco_users where lower(email) = lower($1)', [g.email])).rows[0], fresh = false, reclaimed = false;
  if (!u) { u = { id: await createUser(pool, { ...g, pw: randomBytes(32).toString('base64url'), terms: TERMS, owner, lab }), verified_at: null }; fresh = true; }
  else if (!u.verified_at) { await dropPass(pool, u.id, randomBytes(32).toString('base64url')); reclaimed = true; }
  if (!u.verified_at) await verified(pool, u.id);
  return { id: u.id, fresh, reclaimed };
}
async function dropPass(db: Q, id: string, pw: string) { await db.query('update eco_users set pass_hash = $2, fails = 0, locked_until = null where id = $1', [id, await hashPass(pw)]); await db.query('delete from eco_user_sessions where user_id = $1', [id]); await db.query("update eco_auth_tokens set used_at = now() where user_id = $1 and kind = 'reset' and used_at is null", [id]); }

// ---- ลิงก์ในอีเมล ----
const LIFE = { verify: '24 hours', reset: '30 minutes' };
export type Kind = keyof typeof LIFE;
export async function makeToken(db: Q, id: string, kind: Kind) {
  const t = randomBytes(32).toString('base64url');
  await db.query('delete from eco_auth_tokens where user_id = $1 and kind = $2', [id, kind]); // ลิงก์ใหม่ทำให้ลิงก์เก่าใช้ไม่ได้
  await db.query(`insert into eco_auth_tokens (token_hash, user_id, kind, expires_at) values ($1,$2,$3, now() + interval '${LIFE[kind]}')`, [sha(t), id, kind]); return t;
}
async function takeToken(db: Q, t: unknown, kind: Kind): Promise<string> {
  const r = typeof t === 'string' && /^[\w-]{43}$/.test(t) ? (await db.query('update eco_auth_tokens set used_at = now() where token_hash = $1 and kind = $2 and used_at is null and expires_at > now() returning user_id', [sha(t), kind])).rows[0] : null;
  if (!r) throw new Err(410, 'link', 'ลิงก์นี้หมดอายุหรือใช้ไปแล้ว ขอลิงก์ใหม่อีกครั้ง'); return r.user_id;
}
export const verifyLink = async (pool: Pool, t: unknown) => verified(pool, await takeToken(pool, t, 'verify'));
// ตั้งรหัสใหม่: ออกจากระบบทุกเครื่อง (QUARK และ GHOLA) · เปิดลิงก์จากอีเมลได้ = ยืนยันอีเมลแล้วด้วย
export async function resetLink(pool: Pool, t: unknown, pw: unknown) {
  if (!okPass(pw)) throw new Err(400, 'password', 'รหัสผ่านต้องยาว 8 ถึง 200 ตัว');
  const id = await takeToken(pool, t, 'reset'); await dropPass(pool, id, pw as string); await verified(pool, id); return id;
}
export const userByEmail = async (db: Q, email: string): Promise<{ id: string; email: string } | undefined> => (await db.query('select id, email from eco_users where lower(email) = lower($1)', [email])).rows[0];

// ---- เข้าสู่ระบบด้วยรหัสผ่าน: ผิด 5 ครั้งล็อก 15 นาที ----
export async function passUser(db: Q, email: string, pw: string): Promise<string> {
  const bad = () => new Err(401, 'bad', 'อีเมลหรือรหัสผ่านไม่ถูกต้อง');
  const u = (await db.query('select id, pass_hash, coalesce(locked_until > now(), false) as locked from eco_users where lower(email) = lower($1)', [email])).rows[0];
  if (!u) { await hashPass(pw); throw bad(); }
  if (u.locked) throw new Err(429, 'locked', 'ลองผิดหลายครั้ง รอ 15 นาทีแล้วลองใหม่');
  if (!(await checkPass(pw, u.pass_hash))) { await db.query("update eco_users set fails = fails + 1, locked_until = case when fails + 1 >= 5 then now() + interval '15 minutes' end where id = $1", [u.id]); throw bad(); }
  await db.query('update eco_users set fails = 0, locked_until = null where id = $1', [u.id]); return u.id;
}
export const tidy = (db: Q) => db.query("with a as (delete from eco_rate where until < now() - interval '1 day') delete from eco_auth_tokens where expires_at < now() - interval '7 days'");
