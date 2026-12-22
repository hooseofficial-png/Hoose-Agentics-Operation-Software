// Workspace ร่วม: ข้อมูลของ Workspace ที่มีสมาชิกเก็บแยกใน eco_shared_space ให้ทุกคนเห็นตัวเดียวกัน
import { createHash } from 'node:crypto';
import { all, db, one } from './db';
export const sid = (owner: string, space: string) => 'p_' + createHash('sha256').update(owner + ':' + space).digest('hex').slice(0, 12);
// Workspace ที่ผู้ใช้นี้เป็นสมาชิก (ของคนอื่น)
export const joined = (me: string) => all(`select m.owner_id, m.space_id, coalesce(p.name, '') as name, s.data, s.ver, u.name as owner_name
  from eco_party_members m left join eco_party p on p.owner_id = m.owner_id and p.space_id = m.space_id
  left join eco_shared_space s on s.owner_id = m.owner_id and s.space_id = m.space_id join eco_users u on u.id = m.owner_id where m.member_id = $1`, [me]);
// Workspace ของผู้ใช้นี้ที่มีคนอื่นเข้าร่วม
export const hosted = (me: string) => all('select distinct m.space_id, s.ver from eco_party_members m left join eco_shared_space s on s.owner_id = m.owner_id and s.space_id = m.space_id where m.owner_id = $1', [me]);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
// base = รุ่นที่เครื่องนั้นเห็นล่าสุด · ถ้ามีคนอื่นแก้หลังจากนั้น ไม่เขียนทับ (เครื่องนั้นจะได้ของใหม่ในรอบเช็กถัดไป)
export async function writeShared(owner: string, space: string, data: unknown, by: string, base?: number): Promise<{ ver: number; data?: unknown; conflict?: boolean }> {
  const cur = await one('select data, ver from eco_shared_space where owner_id = $1 and space_id = $2', [owner, space]);
  if (cur && same(cur.data, data)) return { ver: cur.ver };
  if (cur && base != null && base !== cur.ver) return { ver: cur.ver, data: cur.data, conflict: true };
  const r = await one(`insert into eco_shared_space (owner_id, space_id, data, ver, updated_by) values ($1,$2,$3,1,$4)
    on conflict (owner_id, space_id) do update set data = excluded.data, ver = eco_shared_space.ver + 1, updated_by = excluded.updated_by, updated_at = now() returning ver`, [owner, space, JSON.stringify(data), by]);
  return { ver: r.ver };
}
// บันทึกของผู้ใช้: แยก Workspace ร่วมออกไปเก็บที่กลาง · ลงทะเบียน Party Code ของ Workspace ตัวเอง
export async function saveBlob(me: string, blob: any, vers: Record<string, number> = {}) {
  const list: any[] = Array.isArray(blob.list) ? blob.list : [], spaces = blob.spaces ?? {};
  const mine = await joined(me), byId = new Map(mine.map((m) => [sid(m.owner_id, m.space_id), m]));
  for (const w of list.filter((w) => w.shared)) { const m = byId.get(w.id); if (m && spaces[w.id]) { const r = await writeShared(m.owner_id, m.space_id, spaces[w.id], me, vers[w.id] ?? 0); if (!r.conflict) await db.query("update eco_app_state set data = jsonb_set(data, array['spaces', $2::text], $3::jsonb) where account_id = $1 and data->'spaces' ? $2", [m.owner_id, m.space_id, JSON.stringify(spaces[w.id])]); } }
  const own = { ...blob, list: list.filter((w) => !w.shared), spaces: Object.fromEntries(Object.entries(spaces).filter(([k]) => !k.startsWith('p_'))) };
  if (own.list.length && !String(own.cur).startsWith('p_') && !own.list.some((w: any) => w.id === own.cur)) own.cur = own.list[0].id;
  for (const w of own.list) { const s = own.spaces[w.id], code = s?.join; if (typeof code === 'string' && /^[A-Z0-9]{6,8}$/.test(code)) await db.query('insert into eco_party (code, owner_id, space_id, name) values ($1,$2,$3,$4) on conflict (owner_id, space_id) do update set code = excluded.code, name = excluded.name where not exists (select 1 from eco_party x where x.code = excluded.code and x.owner_id <> excluded.owner_id)', [code, me, w.id, String(w.name ?? '').slice(0, 60)]).catch(() => {}); }
  for (const h of await hosted(me)) if (own.spaces[h.space_id]) { const r = await writeShared(me, h.space_id, own.spaces[h.space_id], me, vers[h.space_id] ?? 0); if (r.conflict) own.spaces[h.space_id] = r.data; }
  await db.query('insert into eco_app_state (account_id, data, updated_at) values ($1, $2, now()) on conflict (account_id) do update set data = excluded.data, updated_at = now()', [me, JSON.stringify(own)]);

}
