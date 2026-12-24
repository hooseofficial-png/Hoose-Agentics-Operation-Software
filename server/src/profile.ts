// โปรไฟล์ของผู้ใช้เอง · อ่านและเขียนเฉพาะแถวของคนที่ล็อกอินอยู่
import type { Pool } from 'pg';
import { Err, sid, type Q } from './space.ts';
import { JOBS, SIZES } from '../../lib/onboarding.ts';

const bad = (code: string, say: string) => new Err(400, code, say);
const text = (v: unknown, code: string, say: string) => { if (typeof v !== 'string') throw bad(code, say); const t = v.trim(); if (t.length > 60) throw bad(code, say); return t; };
// รูปย่อจากเบราว์เซอร์เท่านั้น: JPEG แบบ data URL ไม่เกิน 60,000 ตัวอักษร และเนื้อไฟล์ต้องขึ้นต้นแบบ JPEG จริง
export function okAvatar(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 60000) return false; const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(v); if (!m) return false;
  const b = Buffer.from(m[1], 'base64'); return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
}

export async function saveProfile(pool: Pool, me: string, b: any) {
  const has = (k: string) => Object.hasOwn(b, k);
  const name = has('name') ? text(b.name, 'name', 'ชื่อยาวได้ไม่เกิน 60 ตัว') : null; if (name === '') throw bad('name', 'ใส่ชื่อก่อน');
  const title = has('title') ? text(b.title, 'title', 'ตำแหน่งยาวได้ไม่เกิน 60 ตัว') : null;
  let jobs: string[] | null = null;
  if (has('jobs')) { if (!Array.isArray(b.jobs) || b.jobs.some((j: unknown) => typeof j !== 'string' || !JOBS.includes(j))) throw bad('jobs', 'ด้านงานไม่ถูกต้อง'); jobs = JOBS.filter((j) => b.jobs.includes(j)); }
  const other = has('jobOther') ? text(b.jobOther, 'jobOther', 'งานของคุณยาวได้ไม่เกิน 60 ตัว') : null;
  const size = has('size') ? b.size : null; if (has('size') && !SIZES.some(([k]) => k === size)) throw bad('size', 'เลือกขนาดบริษัท');
  const avatar = has('avatar') ? b.avatar : null; if (has('avatar') && !okAvatar(avatar)) throw bad('avatar', 'ใช้รูปนี้ไม่ได้ ลองรูปอื่น');
  const c = await pool.connect();
  try {
    await c.query('begin');
    if (name !== null) await c.query('update eco_users set name = $2 where id = $1', [me, name]);
    await c.query(`insert into eco_profiles as p (user_id, title, jobs, job_other, company_size, avatar) values ($1, coalesce($2, ''), coalesce($3::text[], '{}'), coalesce($4, ''), $5, $6)
      on conflict (user_id) do update set title = coalesce($2, p.title), jobs = coalesce($3::text[], p.jobs), job_other = coalesce($4, p.job_other), company_size = coalesce($5, p.company_size), avatar = coalesce($6, p.avatar), updated_at = now()`, [me, title, jobs, other, size, avatar]);
    await c.query('commit');
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}

// สิ่งที่หน้าเริ่มใช้งานต้องรู้ เพื่อทำต่อจากที่ค้างไว้: โปรไฟล์ Workspace ที่เปิดอยู่ และแอปที่เชื่อมแล้ว
export async function onboarding(db: Q, me: string) {
  const u = (await db.query(`select u.email, u.name, u.verified_at is not null as verified, coalesce(p.title, '') as title, coalesce(p.jobs, '{}') as jobs, coalesce(p.job_other, '') as "jobOther", p.company_size as size, p.avatar
    from eco_users u left join eco_profiles p on p.user_id = u.id where u.id = $1`, [me])).rows[0];
  if (!u) throw new Err(404, 'not_found', 'ไม่พบบัญชีนี้');
  const s = (await db.query("select data->>'cur' as cur, coalesce(data->'list', '[]') as list from eco_app_state where account_id = $1", [me])).rows[0];
  const own: { id: string; name: string }[] = s?.list ?? [];
  const teams = (await db.query("select m.owner_id, m.space_id, m.role, coalesce(p.name, '') as name from eco_party_members m left join eco_party p on p.owner_id = m.owner_id and p.space_id = m.space_id where m.member_id = $1 order by m.joined_at", [me])).rows
    .map((m) => ({ id: sid(m.owner_id, m.space_id), name: m.name || 'Workspace ร่วม', role: m.role as string }));
  const all = [...own.map((w) => ({ id: w.id, name: w.name, role: 'owner' })), ...teams];
  // กติกาเดียวกับ app/[page] ว่าเข้าแอปได้แล้ว ถ้าไม่ตรงกันสองหน้าจะส่งกันไปมาไม่จบ
  const ready = own.length > 0 || String(s?.cur ?? '').startsWith('p_'), space = ready ? all.find((w) => w.id === s?.cur) ?? all[0] ?? null : null;
  const apps = space ? (await db.query("select distinct app from eco_sources where account_id = $1 and workspace_id = $2 and status = 'ok'", [me, space.id])).rows.map((r) => r.app as string) : [];
  return { ...u, space, apps };
}
