// สมาชิกจริงของ Workspace: ใครอยู่บ้าง สิทธิ์อะไร อยู่หน้าไหนตอนนี้ และลิงก์เชิญ · ไม่ส่งอีเมลหรือรหัสบัญชีออกไป
import { createHash, randomInt } from 'node:crypto';
import { spaceOf, Err, type Q, type Space } from './space.ts';
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', PAGE = /^[A-Za-z]{1,20}$/, LIVE = 45;
const newCode = () => Array.from({ length: 8 }, () => ABC[randomInt(ABC.length)]).join('');
const role = (r: unknown) => { if (r !== 'edit' && r !== 'view') throw new Err(400, 'role', 'เลือกสิทธิ์: แก้ไขได้ หรือ ดูอย่างเดียว'); return r; };
// รหัสในหน้าจอ: เจ้าของคือ me เสมอ (ข้อมูลเดิมใช้รหัสนี้) · คนอื่นเป็นรหัสที่ย้อนกลับไปหาบัญชีไม่ได้
export const face = (at: { owner: string; space: string }, id: string) => id === at.owner ? 'me' : 'u' + createHash('sha256').update(at.owner + ':' + at.space + ':' + id).digest('hex').slice(0, 12);
const mineOnly = (at: Space) => { if (!at.mine) throw new Err(403, 'owner', 'เฉพาะเจ้าของ Workspace'); };

async function view(db: Q, me: string, at: Space) {
  const rows = (await db.query(`select u.id, u.name, x.role, x.joined_at, p.page, coalesce(p.seen_at > now() - interval '${LIVE} seconds', false) as online
    from (select $1::uuid as id, 'owner' as role, null::timestamptz as joined_at union all select member_id, role, joined_at from eco_party_members where owner_id = $1 and space_id = $2) x
    join eco_users u on u.id = x.id left join eco_presence p on p.owner_id = $1 and p.space_id = $2 and p.account_id = x.id order by x.joined_at nulls first, u.id`, [at.owner, at.space])).rows;
  const link = at.mine ? (await db.query('select code, role from eco_party where owner_id = $1 and space_id = $2', [at.owner, at.space])).rows[0] ?? null : undefined;
  return { id: face(at, me), role: at.role, members: rows.map((r) => ({ id: face(at, r.id), name: r.name?.trim() || 'ไม่ระบุชื่อ', role: r.role as string, online: r.online as boolean, page: r.online ? r.page as string : '' })), ...(at.mine ? { link } : {}) };
}
// หน้าจอบอกทุก 15 วินาทีว่ายังเปิดหน้านี้อยู่ และได้รายชื่อล่าสุดกลับไป
export async function beat(db: Q, me: string, b: any) {
  const at = await spaceOf(db, me, b?.ws); if (typeof b.page !== 'string' || !PAGE.test(b.page)) throw new Err(400, 'page', 'ไม่รู้จักหน้านี้');
  await db.query('insert into eco_presence (owner_id, space_id, account_id, page) values ($1,$2,$3,$4) on conflict (owner_id, space_id, account_id) do update set page = excluded.page, seen_at = now()', [at.owner, at.space, me, b.page]);
  return view(db, me, at);
}
export async function team(db: Q, me: string, ws: unknown) { return view(db, me, await spaceOf(db, me, ws)); }

// ลิงก์เชิญ: สร้างครั้งแรก เปลี่ยนสิทธิ์ที่คนใหม่จะได้ หรือออกรหัสใหม่ (รหัสเดิมใช้ไม่ได้ทันที)
export async function setLink(db: Q, me: string, b: any) {
  const at = await spaceOf(db, me, b?.ws), r = role(b.role); mineOnly(at); await putLink(db, at, r, b.fresh === true); return view(db, me, at);
}
async function putLink(db: Q, at: Space, r: string, fresh: boolean) {
  for (let i = 0; ; i++) try {
    await db.query('insert into eco_party (code, owner_id, space_id, name, role) values ($1,$2,$3,$4,$5) on conflict (owner_id, space_id) do update set role = excluded.role, name = excluded.name, code = case when $6 then excluded.code else eco_party.code end', [newCode(), at.owner, at.space, at.name, r, fresh]); return;
  } catch (e: any) { if (e.code !== '23505' || i > 4) throw e; }
}
async function who(db: Q, at: Space, id: unknown) {
  const m = (await db.query('select member_id from eco_party_members where owner_id = $1 and space_id = $2', [at.owner, at.space])).rows.find((x) => face(at, x.member_id) === id);
  if (!m) throw new Err(404, 'not_found', 'ไม่พบสมาชิกคนนี้'); return m.member_id as string;
}
export async function setRole(db: Q, me: string, b: any) {
  const at = await spaceOf(db, me, b?.ws), r = role(b.role); mineOnly(at); const id = await who(db, at, b.member);
  await db.query('update eco_party_members set role = $4 where owner_id = $1 and space_id = $2 and member_id = $3', [at.owner, at.space, id, r]); return view(db, me, at);
}
// เจ้าของเอาออก (และเปลี่ยนรหัสเชิญ คนที่ถูกเอาออกจะใช้ลิงก์เดิมกลับมาไม่ได้) หรือสมาชิกออกเอง
export async function out(db: Q, me: string, ws: unknown, member: unknown) {
  const at = await spaceOf(db, me, ws), id = await who(db, at, member); if (id !== me) mineOnly(at);
  await db.query('delete from eco_party_members where owner_id = $1 and space_id = $2 and member_id = $3', [at.owner, at.space, id]);
  await db.query('delete from eco_presence where owner_id = $1 and space_id = $2 and account_id = $3', [at.owner, at.space, id]);
  if (id === me) return { left: true };
  const l = (await db.query('select role from eco_party where owner_id = $1 and space_id = $2', [at.owner, at.space])).rows[0]; if (l) await putLink(db, at, l.role, true);
  return view(db, me, at);
}
// ก่อนกดเข้าร่วม: บอกว่าเป็น Workspace ของใคร และจะได้สิทธิ์อะไร
export async function peek(db: Q, me: string, code: string) {
  const p = (await db.query('select p.owner_id, p.space_id, p.name, p.role, u.name as owner, exists (select 1 from eco_party_members m where m.owner_id = p.owner_id and m.space_id = p.space_id and m.member_id = $2) as already from eco_party p join eco_users u on u.id = p.owner_id where p.code = $1', [code, me])).rows[0];
  if (!p) throw new Err(404, 'not_found', 'ลิงก์เชิญนี้ใช้ไม่ได้แล้ว ขอลิงก์ใหม่จากเจ้าของ Workspace'); return { name: p.name || 'Workspace', owner: p.owner?.trim() || 'ไม่ระบุชื่อ', role: p.role as string, own: p.owner_id === me, already: p.already as boolean };
}
