// ข้อมูลหน้าจอของบัญชี: บันทึกทีละ Workspace พร้อมเลขรุ่น · รุ่นไม่ตรงไม่เขียนทับ ส่งของล่าสุดกลับไปให้เครื่องนั้นรวมหรือถามผู้ใช้
import type { Pool, PoolClient } from 'pg';
import { Err, sid, type Q } from './space.ts';
import { same } from '../../lib/merge.ts';
export type Item = { id: string; name: string; kind?: string };
export type Conflict = { id: string; ver: number; data?: any; gone?: boolean; view?: boolean };
export type Save = { put?: Item[]; del?: { id: string; base: number }[]; cur?: string; spaces?: Record<string, { base: number; data: any }> };
type Obj = Record<string, any>;
const ID = /^[A-Za-z0-9_-]{1,40}$/, obj = (x: any): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const bad = (say: string) => new Err(400, 'bad_request', say), int = (v: unknown) => { if (!Number.isInteger(v) || (v as number) < 0) throw bad('ข้อมูลรุ่นไม่ถูกต้อง'); return v as number; };
const own = (v: unknown) => { if (typeof v !== 'string' || !ID.test(v) || v.startsWith('p_') || v in {}) throw bad('รหัส Workspace ไม่ถูกต้อง'); return v; };

const joined = async (db: Q, me: string, light = false) => (await db.query(`select m.owner_id, m.space_id, m.role, coalesce(p.name, '') as name, ${light ? '' : 's.data, '}s.ver, u.name as owner_name
  from eco_party_members m left join eco_party p on p.owner_id = m.owner_id and p.space_id = m.space_id
  left join eco_shared_space s on s.owner_id = m.owner_id and s.space_id = m.space_id join eco_users u on u.id = m.owner_id where m.member_id = $1 order by m.joined_at`, [me])).rows;
const hosted = async (db: Q, me: string, light = false) => (await db.query('select s.space_id, s.ver' + (light ? '' : ', s.data') + ' from eco_shared_space s where s.owner_id = $1 and exists (select 1 from eco_party_members m where m.owner_id = s.owner_id and m.space_id = s.space_id)', [me])).rows;
const clean = (d: any) => ({ cur: d?.cur, list: Array.isArray(d?.list) ? d.list as Item[] : [], spaces: obj(d?.spaces) ? d.spaces as Obj : {} });

// ทุกอย่างที่บัญชีนี้เห็น · Workspace ที่มีสมาชิกใช้ชุดกลางเสมอ
// คำตอบที่มียอดส่วนตัวของคนถาม (priv) ไม่ลงชุดกลางที่สมาชิกอ่านได้
const open = (d: any) => d?.chat?.msgs?.some?.((m: any) => m?.priv) ? { ...d, chat: { ...d.chat, msgs: d.chat.msgs.filter((m: any) => !m?.priv) } } : d;
export async function loadState(db: Q, me: string) {
  const r = (await db.query('select data, vers from eco_app_state where account_id = $1', [me])).rows[0], host = await hosted(db, me), shared = (await joined(db, me)).filter((m) => m.data).map((m) => ({ id: sid(m.owner_id, m.space_id), name: m.name || 'Workspace ร่วม', owner: m.owner_name, data: m.data, ver: m.ver }));
  if (!r) return { data: null, vers: {} as Record<string, number>, shared };
  const d = clean(r.data), v: Record<string, number> = { '@': r.vers['@'] ?? 1 };
  for (const w of d.list) v[w.id] = r.vers[w.id] ?? 1;
  for (const h of host) if (h.space_id in d.spaces) { d.spaces[h.space_id] = h.data; v[h.space_id] = h.ver; }
  return { data: d, vers: v, shared };
}
// เฉพาะที่ใหม่กว่าที่เครื่องนั้นมี · เรียกทุก 5 วินาที จึงดูเลขรุ่นก่อน แล้วค่อยอ่านเนื้อหาเฉพาะที่เปลี่ยน
export async function changes(db: Q, me: string, have: Record<string, number>) {
  const r = (await db.query("select data->'list' as list, vers from eco_app_state where account_id = $1", [me])).rows[0], list: Item[] = Array.isArray(r?.list) ? r.list : [], host = new Map((await hosted(db, me, true)).map((h) => [h.space_id, h.ver])), mem = (await joined(db, me, true)).filter((m) => m.ver != null);
  const has = (id: string) => Number.isInteger(have[id]) ? have[id] : 0, ver = (id: string): number => host.get(id) ?? r.vers[id] ?? 1, spaces: any[] = [];
  for (const w of list.filter((w) => ver(w.id) > has(w.id))) { const x = host.has(w.id) ? (await db.query('select data, ver from eco_shared_space where owner_id = $1 and space_id = $2', [me, w.id])).rows[0] : (await db.query("select data->'spaces'->$2 as data, coalesce((vers->>$2)::int, 1) as ver from eco_app_state where account_id = $1", [me, w.id])).rows[0]; if (x?.data) spaces.push({ id: w.id, ...x }); }
  for (const m of mem) { const id = sid(m.owner_id, m.space_id); if (m.ver <= has(id)) continue; const x = (await db.query('select data, ver from eco_shared_space where owner_id = $1 and space_id = $2', [m.owner_id, m.space_id])).rows[0]; if (x) spaces.push({ id, name: m.name || 'Workspace ร่วม', owner: m.owner_name, shared: true, ...x }); }
  const live = new Set([...list.map((w) => w.id), ...mem.map((m) => sid(m.owner_id, m.space_id))]), at: number = r?.vers['@'] ?? 1;
  return { spaces, gone: Object.keys(have).filter((id) => id !== '@' && !live.has(id)), ...(r && at > has('@') ? { list: { ver: at, items: list } } : {}) };
}

export async function saveState(pool: Pool, me: string, b: Save) {
  const put = b.put ?? [], del = b.del ?? [], spaces = b.spaces ?? {}; if (!Array.isArray(put) || !Array.isArray(del) || !obj(spaces) || put.length > 100 || Object.keys(spaces).length > 100) throw bad('รูปแบบข้อมูลไม่ถูกต้อง');
  const puts = put.map((w) => { const name = String(w?.name ?? '').trim().slice(0, 60); if (!name) throw bad('Workspace ต้องมีชื่อ'); return { id: own(w?.id), name, ...(typeof w.kind === 'string' ? { kind: w.kind.slice(0, 20) } : {}) }; });
  for (const [id, x] of Object.entries(spaces)) { if (!id.startsWith('p_')) own(id); int(x?.base); if (!obj(x.data)) throw bad('รูปแบบข้อมูลไม่ถูกต้อง'); }
  const c = await pool.connect(), vers: Record<string, number> = {}, conflicts: Conflict[] = [];
  try {
    await c.query('begin'); await c.query(`insert into eco_app_state (account_id, data) values ($1, '{"list":[],"spaces":{}}') on conflict do nothing`, [me]);
    const mem = new Map((await joined(c, me)).map((m) => [sid(m.owner_id, m.space_id), m]));
    for (const id of Object.keys(spaces)) if (id.startsWith('p_') && !mem.has(id)) { conflicts.push({ id, ver: 0, gone: true }); }
    // ล็อกแถวตามลำดับเดียวกันทุกครั้ง กันสองเครื่องรอกันเอง
    const owners = [...new Set([me, ...Object.keys(spaces).flatMap((id) => mem.get(id)?.owner_id ?? [])])];
    const rows = (await c.query('select account_id, data, vers from eco_app_state where account_id = any($1::uuid[]) order by account_id for update', [owners])).rows, row = rows.find((r) => r.account_id === me), d = clean(row.data), V: Record<string, number> = { ...row.vers }, host = new Map((await hosted(c, me)).map((h) => [h.space_id, h]));
    const has = (id: string) => Object.hasOwn(d.spaces, id), now = (id: string) => host.get(id)?.ver ?? V[id] ?? 1, seen = (id: string) => host.get(id)?.data ?? d.spaces[id]; let list = d.list, moved = false;
    for (const x of del) {
      const id = own(x?.id); if (!has(id)) continue; if (int(x.base) !== now(id)) { conflicts.push({ id, ver: now(id), data: seen(id) }); continue; }
      delete d.spaces[id]; delete V[id]; list = list.filter((w) => w.id !== id); moved = true;
    }
    for (const w of puts) { if (!has(w.id) && !Object.hasOwn(spaces, w.id)) continue; const i = list.findIndex((y) => y.id === w.id); if (i >= 0 && same(list[i], { ...list[i], ...w })) continue; list = i >= 0 ? list.map((y, j) => j === i ? { ...y, ...w } : y) : [...list, w]; moved = true; }
    for (const [id, x] of Object.entries(spaces)) {
      if (id.startsWith('p_')) { const m = mem.get(id); if (m) await shared(c, m.owner_id, m.space_id, x, id, m.role === 'view'); continue; }
      if (!has(id)) { if (x.base) { conflicts.push({ id, ver: 0, gone: true }); continue; } d.spaces[id] = x.data; V[id] = vers[id] = 1; if (!list.some((w) => w.id === id)) list = [...list, { id, name: 'Workspace', kind: 'บริษัท' }]; moved = true; continue; }
      if (host.has(id)) { if (await shared(c, me, id, x, id)) { d.spaces[id] = x.data; V[id] = vers[id]; } continue; }
      const cur = seen(id); if (same(cur, x.data)) { vers[id] = now(id); continue; } if (x.base !== now(id)) { conflicts.push({ id, ver: now(id), data: cur }); continue; }
      d.spaces[id] = x.data; V[id] = vers[id] = now(id) + 1;
    }
    list = list.filter((w) => has(w.id)); if (moved) V['@'] = (V['@'] ?? 1) + 1; vers['@'] = V['@'] ?? 1;
    const at = typeof b.cur === 'string' && ID.test(b.cur) && (has(b.cur) || mem.has(b.cur)) ? b.cur : d.cur && (has(d.cur) || mem.has(d.cur)) ? d.cur : list[0]?.id;
    await c.query('update eco_app_state set data = $2, vers = $3, updated_at = now() where account_id = $1', [me, JSON.stringify({ cur: at, list, spaces: d.spaces }), JSON.stringify(V)]);
    if (moved) { for (const w of list) if (ID.test(w.id)) await c.query('select eco_space_register($1,$2,$3)', [me, w.id, w.name]); await c.query('update eco_space_map set removed_at = now() where owner_id = $1 and removed_at is null and space_id <> all($2::text[])', [me, list.map((w) => w.id)]); }
    // ชื่อบนหน้าเชิญตามชื่อ Workspace เสมอ · รหัสเชิญสร้างที่ server เท่านั้น (members.ts) ไม่รับจากหน้าจอ
    if (moved) await c.query('update eco_party p set name = l.name from jsonb_to_recordset($2::jsonb) as l(id text, name text) where p.owner_id = $1 and p.space_id = l.id and p.name <> l.name', [me, JSON.stringify(list.map((w) => ({ id: w.id, name: w.name })))]);
    await c.query('commit');
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
  return { ok: true, vers, conflicts };

  // ชุดกลางของ Workspace ร่วม: เทียบรุ่นและเขียนในคำสั่งเดียว
  async function shared(c: PoolClient, owner: string, space: string, x: { base: number; data: any }, id: string, look = false) {
    const cur = (await c.query('select data, ver from eco_shared_space where owner_id = $1 and space_id = $2', [owner, space])).rows[0]; if (!cur) { conflicts.push({ id, ver: 0, gone: true }); return false; }
    x = { ...x, data: open(x.data) };
    if (same(cur.data, x.data)) { vers[id] = cur.ver; return false; }
    // สิทธิ์ดูอย่างเดียว: ไม่เขียน ส่งของจริงกลับไปแทน
    if (look) { conflicts.push({ id, ver: cur.ver, data: cur.data, view: true }); return false; }
    const r = (await c.query('update eco_shared_space set data = $3, ver = ver + 1, updated_by = $5, updated_at = now() where owner_id = $1 and space_id = $2 and ver = $4 returning ver', [owner, space, JSON.stringify(x.data), x.base, me])).rows[0];
    if (!r) { conflicts.push({ id, ver: cur.ver, data: cur.data }); return false; }
    vers[id] = r.ver; if (owner !== me) await c.query("update eco_app_state set data = jsonb_set(data, array['spaces', $2::text], $3::jsonb), vers = jsonb_set(vers, array[$2::text], to_jsonb($4::int)) where account_id = $1 and data->'spaces' ? $2", [owner, space, JSON.stringify(x.data), r.ver]); return true;
  }
}
// หน้าที่เปิดค้างไว้ก่อนอัปเดตส่งข้อมูลทั้งก้อนมาแบบเดิม: รับไว้เหมือนเดิมจนกว่าจะโหลดหน้าใหม่ แต่ไม่ลบ Workspace ที่หน้านั้นไม่รู้จัก
export async function saveOld(pool: Pool, me: string, blob: any, vers: Record<string, number> = {}) {
  const s = await loadState(pool, me), d = clean(blob), names = new Map(d.list.map((w) => [w.id, w])); if (!d.list.length) return { ok: true, vers: {}, conflicts: [] as Conflict[] };
  const spaces = Object.fromEntries(Object.entries(d.spaces).filter(([id, x]) => names.has(id) && ID.test(id) && obj(x)).map(([id, data]) => [id, { base: vers[id] ?? s.vers[id] ?? s.shared.find((x) => x.id === id)?.ver ?? 0, data }]));
  return saveState(pool, me, { cur: d.cur, spaces, put: d.list.filter((w: any) => !w.shared && !String(w.id).startsWith('p_') && String(w.name ?? '').trim()) });
}
// Workspace ใหม่ว่างเปล่า (หน้าเริ่มต้น)
export async function newSpace(pool: Pool, me: string, id: string, name: string, kind: string) { await saveState(pool, me, { cur: id, put: [{ id, name, kind }], spaces: { [id]: { base: 0, data: { fresh: true, real: 1 } } } }); return id; }
// เข้าร่วมด้วย Party Code · เลขรุ่นของชุดกลางต่อจากของเจ้าของ เครื่องที่เปิดค้างอยู่จึงไม่ชนเอง
export async function joinSpace(pool: Pool, me: string, code: string) {
  const c = await pool.connect();
  try {
    await c.query('begin'); const p = (await c.query('select * from eco_party where code = $1', [code])).rows[0]; if (!p) throw new Err(404, 'not_found', 'ไม่พบ Party Code นี้ ตรวจรหัสอีกครั้ง'); if (p.owner_id === me) throw new Err(400, 'own', 'นี่คือ Workspace ของคุณเอง');
    await c.query('select 1 from eco_app_state where account_id = any($1::uuid[]) order by account_id for update', [[p.owner_id, me]]);
    const o = (await c.query("select data->'spaces'->$2 as d, coalesce((vers->>$2)::int, 1) as ver from eco_app_state where account_id = $1", [p.owner_id, p.space_id])).rows[0]; if (!o?.d) throw new Err(404, 'not_found', 'Workspace นี้ไม่มีแล้ว');
    const alone = !(await c.query('select 1 from eco_party_members where owner_id = $1 and space_id = $2', [p.owner_id, p.space_id])).rowCount;
    // ยังไม่มีสมาชิก: ชุดของเจ้าของคือของล่าสุด · มีสมาชิกแล้ว: ห้ามแตะชุดกลาง
    if (alone) await c.query('insert into eco_shared_space (owner_id, space_id, data, ver, updated_by) values ($1,$2,$3,$4,$1) on conflict (owner_id, space_id) do update set data = excluded.data, ver = greatest(eco_shared_space.ver, excluded.ver) + 1, updated_at = now()', [p.owner_id, p.space_id, JSON.stringify(open(o.d)), o.ver]);
    await c.query('insert into eco_party_members (owner_id, space_id, member_id, role) values ($1,$2,$3,$4) on conflict do nothing', [p.owner_id, p.space_id, me, p.role]); const id = sid(p.owner_id, p.space_id);
    await c.query(`insert into eco_app_state (account_id, data) values ($1, jsonb_build_object('cur', $2::text, 'list', '[]'::jsonb, 'spaces', '{}'::jsonb)) on conflict (account_id) do update set data = jsonb_set(eco_app_state.data, '{cur}', to_jsonb($2::text))`, [me, id]);
    await c.query('commit'); return { id, name: p.name as string };
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}
