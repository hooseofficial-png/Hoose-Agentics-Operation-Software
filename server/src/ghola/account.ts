// บัญชีของ GHOLA: สมัคร เข้าสู่ระบบ ยืนยันอีเมล ลืมรหัส Google session และรับสิทธิ์บัญชีที่ย้ายมา · ใช้ฐาน GHOLA เท่านั้น
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { hashPass, checkPass } from '../../../lib/pass.ts';
import { Err, tx, type Pool, type User } from './store.ts';
export type GEnv = { ANTHROPIC_API_KEY?: string; ANTHROPIC_BASE_URL?: string; AI_BUDGET_MS?: string; SECRET?: string; OWNER?: string };
const FREE = 100, sha = (t: string) => createHash('sha256').update(t).digest('hex'), token = () => randomBytes(32).toString('base64url'), TOK = /^[\w-]{43}$/;
export const okEmail = (e: string) => e.length <= 254 && /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(e);
export const okPass = (p: unknown): p is string => typeof p === 'string' && p.length >= 8 && p.length <= 200;
const boss = (env: GEnv, e: string) => !!env.OWNER && env.OWNER.toLowerCase() === e.toLowerCase();

export async function limit(db: Pool, env: GEnv, kind: string, who: string, max: number, secs: number, say = 'ลองถี่เกินไป รอสักครู่แล้วลองใหม่') {
  const key = kind + ':' + createHmac('sha256', env.SECRET ?? 'local').update(who.toLowerCase()).digest('hex').slice(0, 32);
  if (!(await db.query('select qs_hit($1,$2,$3) as ok', [key, max, secs])).rows[0].ok) throw new Err(429, 'too_many', say);
}

/* ---------- สมัครและยืนยัน ---------- */
export async function signUp(db: Pool, env: GEnv, n: { email: string; name: string; pw: string | null }): Promise<string> {
  const email = n.email.trim().toLowerCase(); if (!okEmail(email)) throw new Err(400, 'email', 'อีเมลไม่ถูกต้อง'); if (n.pw !== null && !okPass(n.pw)) throw new Err(400, 'password', 'รหัสผ่านต้องยาว 8 ถึง 200 ตัว');
  const hash = n.pw === null ? null : await hashPass(n.pw);
  return tx(db, async (c) => {
    await c.query("select pg_advisory_xact_lock(hashtext('qs_signup'))"); if ((await c.query('select 1 from qs_users where lower(email) = $1', [email])).rowCount) throw new Err(409, 'exists', 'อีเมลนี้สมัครแล้ว ลองเข้าสู่ระบบ');
    if (!boss(env, email)) { const s = (await c.query("select signup_open, signup_day_cap, (select count(*)::int from qs_users where created_at >= date_trunc('day', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok') as n from qs_settings")).rows[0]; if (!s.signup_open) throw new Err(403, 'closed', 'ตอนนี้ปิดรับสมัครชั่วคราว'); if (s.n >= s.signup_day_cap) throw new Err(429, 'day_cap', 'วันนี้มีคนสมัครเต็มแล้ว ลองใหม่พรุ่งนี้'); }
    const id = (await c.query('insert into qs_accounts default values returning id')).rows[0].id; await c.query('insert into qs_users (id, email, name, pass_hash) values ($1,$2,$3,$4)', [id, email, n.name.trim().slice(0, 60), hash]); return id;
  });
}
export async function verified(db: Pool, env: GEnv, id: string) {
  return tx(db, async (c) => {
    const u = (await c.query('update qs_users set verified_at = coalesce(verified_at, now()) where id = $1 returning email', [id])).rows[0]; if (!u) throw new Err(404, 'not_found', 'ไม่พบบัญชีนี้');
    if (boss(env, u.email)) { await c.query("update qs_accounts set plan = 'owner' where id = $1", [id]); return { credits: 0 }; }
    if (!(await c.query('insert into qs_free_grants (email_key, account_id, credits) values (qs_email_key($1),$2,$3) on conflict do nothing', [u.email, id, FREE])).rowCount) return { credits: 0 };
    await c.query('update qs_accounts set credits_left = credits_left + $2 where id = $1', [id, FREE]); return { credits: FREE };
  });
}
export async function passIn(db: Pool, email: string, pw: string): Promise<string> {
  const bad = () => new Err(401, 'bad', 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'), u = (await db.query('select id, pass_hash, coalesce(locked_until > now(), false) as locked from qs_users where lower(email) = lower($1)', [email.trim()])).rows[0];
  if (!u?.pass_hash) { await hashPass(pw.slice(0, 200)); throw bad(); } if (u.locked) throw new Err(429, 'locked', 'ลองผิดหลายครั้ง รอ 15 นาทีแล้วลองใหม่');
  if (!(await checkPass(pw.slice(0, 200), u.pass_hash))) { await db.query("update qs_users set fails = fails + 1, locked_until = case when fails + 1 >= 5 then now() + interval '15 minutes' end where id = $1", [u.id]); throw bad(); }
  await db.query('update qs_users set fails = 0, locked_until = null where id = $1', [u.id]); return u.id;
}
// Google ยืนยันอีเมลแล้ว · บัญชีเดิมที่ไม่เคยยืนยัน: ยกเลิกรหัสและ session เก่าก่อน
export async function googleIn(db: Pool, env: GEnv, g: { email: string; name: string }): Promise<string> {
  const u = (await db.query('select id, verified_at from qs_users where lower(email) = lower($1)', [g.email])).rows[0], id = u?.id ?? await signUp(db, env, { ...g, pw: null });
  if (u && !u.verified_at) await setPass(db, id, null); if (!u?.verified_at) await verified(db, env, id); return id;
}
async function setPass(db: Pool, id: string, pw: string | null) { const h = pw === null ? null : await hashPass(pw); await tx(db, async (c) => { await c.query('update qs_users set pass_hash = $2, fails = 0, locked_until = null where id = $1', [id, h]); await c.query('delete from qs_sessions where user_id = $1', [id]); await c.query("update qs_auth_tokens set used_at = now() where user_id = $1 and used_at is null", [id]); }); }

/* ---------- ลิงก์ในอีเมล ---------- */
const LIFE = { verify: '24 hours', reset: '30 minutes' };
export async function mint(db: Pool, id: string, kind: keyof typeof LIFE) { const t = token(); await db.query('delete from qs_auth_tokens where user_id = $1 and kind = $2', [id, kind]); await db.query(`insert into qs_auth_tokens (token_hash, user_id, kind, expires_at) values ($1,$2,$3, now() + interval '${LIFE[kind]}')`, [sha(t), id, kind]); return t; }
async function take(db: Pool, t: unknown, kind: keyof typeof LIFE): Promise<string> { const r = typeof t === 'string' && TOK.test(t) ? (await db.query('update qs_auth_tokens set used_at = now() where token_hash = $1 and kind = $2 and used_at is null and expires_at > now() returning user_id', [sha(t), kind])).rows[0] : null; if (!r) throw new Err(410, 'link', 'ลิงก์นี้หมดอายุหรือใช้ไปแล้ว ขอลิงก์ใหม่อีกครั้ง'); return r.user_id; }
export const verifyBy = async (db: Pool, env: GEnv, t: unknown) => verified(db, env, await take(db, t, 'verify'));
export async function resetBy(db: Pool, env: GEnv, t: unknown, pw: unknown) { if (!okPass(pw)) throw new Err(400, 'password', 'รหัสผ่านต้องยาว 8 ถึง 200 ตัว'); const id = await take(db, t, 'reset'); await setPass(db, id, pw); await verified(db, env, id); return id; }
export const findUser = async (db: Pool, email: string): Promise<{ id: string; email: string } | undefined> => (await db.query('select id, email from qs_users where lower(email) = lower($1)', [email])).rows[0];

/* ---------- session: cookie เก็บ token ฐานเก็บแค่ hash ---------- */
export const DAYS = 30;
export async function openSession(db: Pool, id: string, device = '') { const t = token(); await db.query(`insert into qs_sessions (token_hash, user_id, device, expires_at) values ($1,$2,$3, now() + interval '${DAYS} days')`, [sha(t), id, device.slice(0, 160)]); return t; }
export const closeSession = async (db: Pool, t: string) => { await db.query('delete from qs_sessions where token_hash = $1', [sha(t)]); };
export async function userBy(db: Pool, t?: string): Promise<(User & { verified: boolean; credits: number }) | null> { return t && TOK.test(t) ? (await db.query('update qs_sessions s set seen_at = now() from qs_users u join qs_accounts a on a.id = u.id where s.token_hash = $1 and s.expires_at > now() and u.id = s.user_id returning u.id, u.email, u.name, a.plan, a.credits_left as credits, u.verified_at is not null as verified', [sha(t)])).rows[0] ?? null : null; }

/* ---------- รับสิทธิ์บัญชีที่ย้ายมา: ต้องล็อกอิน ยืนยันอีเมลแล้ว และมีรหัสที่เครื่องมือย้ายออกให้ ---------- */
export async function claim(db: Pool, id: string, t: unknown) {
  if (typeof t !== 'string' || !TOK.test(t)) throw new Err(410, 'claim', 'รหัสรับสิทธิ์ไม่ถูกต้องหรือใช้ไปแล้ว');
  return tx(db, async (c) => {
    if (!(await c.query('select 1 from qs_users where id = $1 and verified_at is not null for update', [id])).rowCount) throw new Err(403, 'verify', 'ยืนยันอีเมลก่อนรับสิทธิ์');
    // Use the same transaction lock as gh_migrate.load: a claim and import cannot overlap.
    await c.query("select pg_advisory_xact_lock(hashtext('gh_migrate'))");
    const old = (await c.query('update qs_claims as candidate set used_at = now(), used_by = $2 where candidate.token_hash = $1 and candidate.used_at is null and candidate.expires_at > now() and not exists (select 1 from qs_claims used where used.account_id = candidate.account_id and used.used_at is not null) returning candidate.account_id', [sha(t), id])).rows[0]?.account_id; if (!old) throw new Err(410, 'claim', 'รหัสรับสิทธิ์ไม่ถูกต้องหรือใช้ไปแล้ว');
    if (old === id) return { agents: 0 };
    // บัญชีที่มีเจ้าของล็อกอินอยู่แล้ว ห้ามโอนออก
    if ((await c.query('select 1 from qs_users where id = $1', [old])).rowCount) throw new Err(409, 'owned', 'บัญชีนี้มีเจ้าของแล้ว');
    if ((await c.query('select 1 from qs_profiles where account_id = $1', [old])).rowCount) await c.query('delete from qs_profiles where account_id = $1', [id]);
    await c.query('delete from qs_reactions r using qs_reactions n where r.account_id = $1 and n.account_id = $2 and n.public_id = r.public_id and n.kind = r.kind', [old, id]);
    let agents = 0; for (const tb of ['qs_agents', 'qs_datasets', 'qs_profiles', 'qs_reactions', 'qs_public_agents', 'qs_public_datasets', 'qs_ai_calls']) { const r = await c.query(`update ${tb} set account_id = $2 where account_id = $1`, [old, id]); if (tb === 'qs_agents') agents = r.rowCount ?? 0; }
    return { agents };
  });
}
