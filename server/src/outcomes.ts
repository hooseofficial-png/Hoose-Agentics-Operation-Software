// ผลงานถาวรของ Workspace: ทุกคำตอบที่ Claude ทำสำเร็จเก็บเป็นหนึ่งรอบ · หน้าจอเก็บแค่รุ่นที่ใช้อยู่ ประวัติเต็มอยู่ที่นี่
import type { Pool } from 'pg';
import { mask } from './brain.ts';
import { patch, whoIs } from '../../lib/outcome.ts';
import { Err, spaceOf, editOf, type Q, type Space } from './space.ts';
type Obj = Record<string, any>;
export type Section = { title: string; points: string[]; who: string; ref: number };
export type Body = { name: string; client: string; sections: Section[]; missing: string[]; decide?: string };
export type Asset = { id: string; kind: string; name: string; why: string; parts: { key: string; name: string }[] };
const KINDS = ['deck', 'contract', 'scope', 'template', 'flow'], MAKES = ['deliver', 'deliver_ref', 'think'];
const obj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v), str = (v: unknown, n: number) => typeof v === 'string' ? v.slice(0, n) : '', list = (v: unknown, n: number): any[] => Array.isArray(v) ? v.slice(0, n) : [];
const aid = (v: unknown) => { if (typeof v !== 'string' || !/^[\w-]{1,80}$/.test(v)) throw new Err(400, 'asset', 'รหัสผลงานไม่ถูกต้อง'); return v; };
// งานที่ไม่มีผลงานให้เก็บ (ถามตอบ เทรน สรุปลูกค้า ออกแบบ Agent) ได้ null · บอกผลงานมาแต่ผิดรูป = 400 ก่อนหัก credits
export function assetOf(action: string, v: unknown): Asset | null {
  if (v === undefined || v === null || !(MAKES.includes(action) || action === 'fix')) return null; if (!obj(v)) throw new Err(400, 'asset', 'ข้อมูลผลงานไม่ถูกต้อง');
  if (!KINDS.includes(v.kind)) throw new Err(400, 'asset', 'ไม่รู้จักชนิดผลงานนี้');
  return { id: aid(v.id), kind: v.kind, name: str(v.name, 120).trim(), why: mask(str(v.why, 500)).trim(), parts: list(v.parts, 20).filter(obj).map((p) => ({ key: str(p.key, 60), name: str(p.name, 60) })) };
}
const sect = (s: any, parts: Asset['parts']): Section => ({ title: str(s?.title, 300), points: list(s?.points, 40).map(String), who: whoIs(s?.who, parts) || (parts.length ? '' : str(s?.who, 60)), ref: Number.isInteger(s?.ref) ? s.ref : 0 });
const first = (a: Asset, d: Obj): Body => a.kind === 'flow'
  ? { name: a.name, client: '', sections: list(d.steps, 40).map((s) => ({ title: String(s?.name ?? ''), points: [String(s?.how ?? '')], who: '', ref: 0 })), missing: [], decide: String(d.decide ?? '') }
  : { name: a.name || str(d.name, 120), client: str(d.client, 120), sections: list(d.sections, 60).map((s) => sect(s, a.parts)), missing: list(d.missing, 20).map(String) };
// ของเดิมที่คนเห็นอยู่ตอนสั่งแก้ (หน้าจอส่งมาพร้อมคำขอ) ไม่ใช่รอบล่าสุดใน server เพราะคนอาจย้อนไปใช้รอบก่อน
const before = (a: Asset, w: unknown): Body => { const b = obj(w) ? w : {}; return { name: a.name || str(b.name, 120), client: str(b.client, 120), sections: list(b.sections, 60).map((s) => ({ ...sect(s, a.parts), who: str(s?.who, 60) })), missing: [] }; };

// เก็บหนึ่งรอบ · เรียกซ้ำด้วยคำขอเดิมไม่เกิดรอบใหม่ · สองคนส่งพร้อมกันได้สองรอบ ไม่ทับกัน
export async function keep(pool: Pool, q: { at: Space; me: string; request: string; action: string; asset: Asset; data: Obj; work?: unknown }): Promise<number | null> {
  const { at, me, request, asset: a, data } = q, c = await pool.connect();
  try {
    await c.query('begin'); await c.query('select pg_advisory_xact_lock(hashtext($1), hashtext($2))', ['eco_outcome', at.id + ' ' + a.id]);
    const had = (await c.query('select round from eco_outcome_rounds where request_id = $1', [request])).rows[0]; if (had) { await c.query('commit'); return had.round; }
    let o = (await c.query('select id from eco_outcomes where workspace_id = $1 and asset_id = $2', [at.id, a.id])).rows[0];
    const old = o && (await c.query('select round, body from eco_outcome_rounds where outcome_id = $1 order by round desc limit 1', [o.id])).rows[0], base = q.action === 'fix' ? before(a, q.work) : null;
    const body: Body = base ? { ...base, client: base.client || old?.body?.client || '', missing: old?.body?.missing ?? [], ...(old?.body?.decide ? { decide: old.body.decide } : {}), sections: patch(base.sections, data.changes, (s) => sect(s, a.parts)) } : first(a, data);
    if (!body.sections.length) { await c.query('rollback'); return null; }
    const name = (a.name || body.name || 'ผลงานไม่มีชื่อ').slice(0, 120), client = body.client.trim() ? (await c.query('select id from eco_clients where workspace_id = $1 and lower(name) = lower($2)', [at.id, body.client.trim()])).rows[0]?.id ?? null : null;
    if (!o) o = (await c.query('insert into eco_outcomes (workspace_id, client_id, kind, name, created_by, asset_id) values ($1,$2,$3,$4,$5,$6) returning id', [at.id, client, a.kind, name, me, a.id])).rows[0];
    let n = old?.round ?? 0; const put = (why: string, b: Body, r: string | null) => c.query('insert into eco_outcome_rounds (outcome_id, round, why, body, request_id, account_id) values ($1,$2,$3,$4,$5,$6)', [o.id, ++n, why, JSON.stringify(b), r, r ? me : null]);
    // ผลงานที่สร้างก่อนมี 017: เก็บของเดิมไว้เป็นรอบแรกก่อน แล้วค่อยเก็บรอบที่แก้
    if (base && !old && base.sections.length) await put('ก่อนแก้ครั้งนี้', base, null);
    await put(a.why || (n ? 'ทำใหม่' : 'รอบแรก'), body, request);
    await c.query('update eco_outcomes set current_round = $2, name = $3, kind = $4, client_id = coalesce($5, client_id) where id = $1', [o.id, n, name, a.kind, client]); await c.query('commit'); return n;
  } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
}

// ประวัติของผลงานหนึ่งชิ้น (ไม่รวมเนื้อหา) · ผลงานที่ยังไม่เคยเก็บได้รายการว่าง
export async function rounds(db: Q, me: string, ws: unknown, asset: unknown) {
  const id = aid(asset), at = await spaceOf(db, me, ws);
  return (await db.query("select r.round, r.why, r.at, coalesce(trim(u.name), '') as by, coalesce(r.account_id = $3, false) as mine, r.account_id is not null as member from eco_outcomes o join eco_outcome_rounds r on r.outcome_id = o.id left join eco_users u on u.id = r.account_id where o.workspace_id = $1 and o.asset_id = $2 order by r.round desc limit 200", [at.id, id, me])).rows;
}
export async function round(db: Q, me: string, ws: unknown, asset: unknown, n: unknown) {
  const id = aid(asset), k = Number(n); if (!Number.isInteger(k) || k < 1 || k > 1e6) throw new Err(400, 'round', 'เลขรอบไม่ถูกต้อง'); const at = await spaceOf(db, me, ws);
  const r = (await db.query('select r.round, r.why, r.at, r.body from eco_outcomes o join eco_outcome_rounds r on r.outcome_id = o.id where o.workspace_id = $1 and o.asset_id = $2 and r.round = $3', [at.id, id, k])).rows[0]; if (!r) throw new Err(404, 'not_found', 'ไม่พบรอบนี้'); return r;
}
// ลบถาวรเมื่อออกจากถังขยะแล้วเท่านั้น: ถ้าข้อมูลที่บันทึกล่าสุดยังอ้างถึงผลงานนี้อยู่ ไม่ลบ
export async function drop(db: Q, me: string, ws: unknown, asset: unknown) {
  const id = aid(asset), at = await editOf(db, me, ws);
  const d = (await db.query("select coalesce((select s.data from eco_shared_space s where s.owner_id = $1 and s.space_id = $2 and exists (select 1 from eco_party_members m where m.owner_id = $1 and m.space_id = $2)), (select a.data->'spaces'->$2 from eco_app_state a where a.account_id = $1)) as d", [at.owner, at.space])).rows[0]?.d;
  if (!d) throw new Err(409, 'busy', 'Workspace ยังบันทึกไม่เสร็จ ลองใหม่อีกครั้ง');
  if (list(d.assets, 1e5).some((x) => x?.id === id) || list(d.trash, 1e5).some((x) => x?.item?.id === id)) throw new Err(409, 'in_use', 'ผลงานนี้ยังอยู่ใน Library หรือถังขยะ');
  const r = await db.query('delete from eco_outcomes where workspace_id = $1 and asset_id = $2 returning id', [at.id, id]); if (!r.rows.length) throw new Err(404, 'not_found', 'ไม่พบผลงานนี้'); return { ok: true };
}
// คำตอบใน eco_ai_calls ถูกล้างหลัง 7 วัน: งานที่ยังไม่ได้รับเปิดจากรอบที่เก็บไว้ ในรูปที่หน้าจอใช้ได้เลย
export async function recall(db: Q, request: string) {
  const r = (await db.query('select r.body, o.kind from eco_outcome_rounds r join eco_outcomes o on o.id = r.outcome_id where r.request_id = $1', [request])).rows[0]; if (!r) return null; const b = r.body as Body;
  return r.kind === 'flow' ? { ...b, steps: b.sections.map((s) => ({ name: s.title, how: s.points.join('\n') })), decide: b.decide ?? '' } : b;
}
// งานที่ผูกกับของชิ้นหนึ่ง → ชื่อที่ใช้จอง · ข้อมูลเทรนและโฟลเดอร์ลูกค้ามี : นำหน้า จึงไม่มีทางชนกับรหัสผลงาน · งานที่ไม่ต้องจองได้ null
export function slotOf(action: string, item: unknown, asset: Asset | null = null): string | null {
  const kind = action === 'train' ? 'data:' : action === 'client_sum' ? 'folder:' : '';
  // เทรนและสรุปต้องจองได้เสมอ · แท็บรุ่นเก่าไม่ส่งรหัสมา ปล่อยผ่านจะเสีย credits ซ้ำได้ จึงให้โหลดใหม่ก่อน
  if (item === undefined || item === null) { if (kind) throw new Err(400, 'reload', 'หน้านี้เป็นรุ่นเก่า โหลดหน้าใหม่แล้วสั่งอีกครั้ง · ครั้งนี้ไม่หัก credits'); return null; }
  if (kind) { if (typeof item !== 'string' || !/^[\w-]{1,60}$/.test(item)) throw new Err(400, 'item', 'รหัสข้อมูลไม่ถูกต้อง'); return kind + item; }
  return asset || ['fix', 'refine', 'agent'].includes(action) ? aid(item) : null;
}
// ชิ้นเดียวกันมีงาน Claude เปิดได้งานเดียว (018) · จองก่อนหัก credits · slot มาจาก slotOf
export async function claim(db: Q, at: Space, me: string, slot: string | null, request: string) {
  if (slot === null) return;
  const holder = (await db.query('select eco_asset_take($1,$2,$3,$4) as h', [at.id, slot, request, me])).rows[0].h; if (!holder) return;
  const who = holder === me ? 'คุณ' : ((await db.query('select name from eco_users where id = $1', [holder])).rows[0]?.name || 'สมาชิกอีกคน') + ' ';
  throw new Err(409, 'busy', who + 'กำลังสั่งชิ้นนี้อยู่ รอให้เสร็จก่อน · ครั้งนี้ไม่หัก credits');
}
// งานที่ไม่ได้เริ่มจริง (credits ไม่พอ AI ปิด ฯลฯ) คืนที่จองทันที
export const unclaim = (db: Q, request: string) => db.query('delete from eco_asset_jobs j where j.request_id = $1 and not exists (select 1 from eco_ai_calls c where c.id = $1)', [request]);
