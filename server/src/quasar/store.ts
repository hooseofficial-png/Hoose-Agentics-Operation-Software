// ฐานข้อมูลของ Quasar: ทุกคำสั่งผูกกับ account_id ของผู้ที่ล็อกอิน
import type pg from 'pg';
import { AG } from '../../../public/quasar/engine.js';
import { norm, chunk, rowChunks, meta, SCOPES, type Agent } from './core.ts';

export class Err extends Error { status: number; code: string; constructor(status: number, code: string, say: string) { super(say); this.status = status; this.code = code; } }
export type User = { id: string; email: string; name: string; plan: string; workspace?: string };
export type Pool = pg.Pool;
export type Row = [string, string, 0 | 1];

export async function tx<T>(db: Pool, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> { const c = await db.connect(); try { await c.query('begin'); const r = await fn(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); } }

const ms = (d: any) => d ? new Date(d).getTime() : 0;
const AGENT = `select a.*, coalesce((select array_agg(d.dataset_id order by d.n) from qs_agent_datasets d where d.agent_id = a.id), '{}') as sets,
  (select json_agg(json_build_object('id', k.id, 'name', k.name, 'last4', k.last4, 'scopes', k.scopes, 'at', extract(epoch from k.created_at) * 1000, 'exp', coalesce(extract(epoch from k.expires_at) * 1000, 0), 'off', k.revoked_at is not null, 'origins', k.origins, 'places', (select coalesce(json_agg(json_build_object('p', p.place, 'n', p.n, 'at', extract(epoch from p.last_at) * 1000) order by p.last_at desc), '[]') from qs_key_places p where p.key_id = k.id)) order by k.created_at desc) from qs_agent_keys k where k.agent_id = a.id) as keys,
  (select json_agg(r order by r.at desc) from (select extract(epoch from created_at) * 1000 as at, before, after, epochs, (result->>'test')::int as test, result->'wtl' as wtl, coalesce((result->>'drop')::boolean, false) as drop from qs_train_runs where agent_id = a.id and status = 'done' order by created_at desc limit 10) r) as runs,
  (select result->'exam' from qs_train_runs where agent_id = a.id and status = 'done' order by created_at desc limit 1) as exam,
  (select json_agg(json_build_object('id', c.id, 'name', c.name, 'about', c.about, 'side', c.side, 'code', c.code, 'runs', c.runs, 'err', c.last_error) order by c.created_at) from qs_codes c where c.agent_id = a.id) as codes,
  (select count(*)::int from qs_train_runs where agent_id = a.id and status = 'done' and not coalesce((result->>'drop')::boolean, false) and not coalesce((result->>'same')::boolean, false)) as wins,
  (select id from qs_train_runs where agent_id = a.id and status = 'running') as running
  from qs_agents a`;
export const toAgent = (r: any): Agent => {
  const a = norm({ ...r.spec, id: r.id, name: r.name, kind: r.kind, brief: r.brief, sets: r.sets, keys: r.keys ?? [], train: { mine: r.spec.mine, lessons: r.lessons, runs: r.runs ?? [], exam: r.exam ?? [] } });
  // Level ใช้กติกาเดียวกับ QUARK: งานสำเร็จ 10 XP · เทรนแล้วเก่งขึ้นจริง 30 XP
  const xp = r.uses * 10 + r.wins * 30, level = Math.floor(Math.sqrt(xp / 30)) + 1;
  return { ...a, at: ms(r.updated_at), ver: r.ver, running: r.running ?? null, active: r.active, uses: r.uses, level, next: 30 * level * level - xp, codes: r.codes ?? [] };
};
export const agents = async (db: Pool, u: string) => (await db.query(AGENT + ' where a.account_id = $1 order by a.updated_at desc', [u])).rows.map(toAgent);
export async function agent(db: { query: any }, u: string, id: string): Promise<Agent> { const r = (await db.query(AGENT + ' where a.account_id = $1 and a.id = $2', [u, id])).rows[0]; if (!r) throw new Err(404, 'not_found', 'ไม่พบ agent นี้ในบัญชีของคุณ'); return toAgent(r); }

// เก็บเฉพาะค่าที่ผ่าน norm() · คะแนน ประวัติเทรน และ key แก้ผ่านทางนี้ไม่ได้
const specOf = (a: Agent) => { const { id, name, kind, keys, sets, brief, train, at, ...s } = a; return { ...s, mine: train.mine }; };
export async function saveAgent(db: Pool, u: string, id: string, raw: any, ver: number) {
  if (!raw || typeof raw !== 'object' || typeof raw.name !== 'string' || !raw.name.trim()) throw new Err(400, 'name', 'ต้องมีชื่อ agent');
  if (typeof raw.role !== 'string' || !raw.role.trim()) throw new Err(400, 'role', 'ต้องมีหน้าที่ของ agent');
  const a = norm({ ...raw, id });
  return tx(db, async (c) => {
    if (!ver) { await c.query('select 1 from eco_accounts where id = $1 for update', [u]); if (Number((await c.query('select count(*) n from qs_agents where account_id = $1', [u])).rows[0].n) >= 200) throw new Err(409, 'limit', 'มี agent ได้สูงสุด 200 ตัวต่อบัญชี'); }
    const p = [id, u, a.name, a.kind, JSON.stringify(specOf(a)), JSON.stringify(a.train.lessons)];
    const r = ver ? await c.query('update qs_agents set name = $3, kind = $4, spec = $5, lessons = $6, ver = ver + 1, updated_at = now() where id = $1 and account_id = $2 and ver = $7 returning ver, updated_at', [...p, ver])
      : await c.query('insert into qs_agents (id, account_id, name, kind, spec, lessons) values ($1,$2,$3,$4,$5,$6) on conflict (id) do nothing returning ver, updated_at', p);
    if (!r.rowCount) { const mine = (await c.query('select 1 from qs_agents where id = $1 and account_id = $2', [id, u])).rowCount; if (ver && !mine) throw new Err(404, 'not_found', 'ไม่พบ agent นี้ในบัญชีของคุณ'); throw new Err(409, 'stale', 'agent นี้ถูกแก้จากอีกหน้าต่าง โหลดหน้าใหม่ก่อนแก้ต่อ'); }
    await c.query('delete from qs_agent_datasets where agent_id = $1 and not (dataset_id = any($2))', [id, a.sets]);
    if (a.sets.length) { const s = await c.query('insert into qs_agent_datasets (agent_id, dataset_id, n) select $1, d.id, x.n from unnest($2::text[]) with ordinality x(id, n) join qs_datasets d on d.id = x.id and d.account_id = $3 on conflict (agent_id, dataset_id) do update set n = excluded.n', [id, a.sets, u]); if (s.rowCount !== new Set(a.sets).size) throw new Err(400, 'set', 'มีชุดข้อมูลที่ไม่อยู่ใน Library ของคุณ'); }
    return { ver: r.rows[0].ver, at: ms(r.rows[0].updated_at) };
  });
}

/* ---------- ความรู้และตัวค้น ---------- */
export const rowsOf = async (db: { query: any }, set: string): Promise<Row[]> => (await db.query('select body, label, checked from qs_dataset_rows where dataset_id = $1 order by n', [set])).rows.map((r: any) => [r.body, r.label, r.checked ? 1 : 0]);
export async function chunksOf(db: Pool, id: string) {
  const k = (await db.query('select name, body from qs_knowledge where agent_id = $1 order by created_at, id', [id])).rows, out: { text: string; src: string }[] = k.flatMap((x) => chunk({ name: x.name, text: x.body }));
  for (const s of (await db.query('select d.id, d.name from qs_agent_datasets a join qs_datasets d on d.id = a.dataset_id where a.agent_id = $1 order by a.n', [id])).rows) out.push(...rowChunks(s.name, await rowsOf(db, s.id)));
  return out;
}
type Brain = { chunks: { text: string; src: string }[]; ctx: (q: string, n?: number) => string };
const cache = new Map<string, { key: string; b: Brain }>(); // เก็บดัชนีล่าสุด 20 ตัวต่อ instance
export async function brain(db: Pool, id: string): Promise<Brain> {
  const key = (await db.query(`select coalesce((select count(*) || '/' || max(created_at) from qs_knowledge where agent_id = $1), '') || coalesce((select string_agg(d.id || d.updated_at, ',' order by a.n) from qs_agent_datasets a join qs_datasets d on d.id = a.dataset_id where a.agent_id = $1), '') as k`, [id])).rows[0].k as string;
  const hit = cache.get(id); if (hit?.key === key) return hit.b;
  const chunks = await chunksOf(db, id), find = AG.makeIndex(chunks), b: Brain = { chunks, ctx: (q, n = 4) => find(q, n).map((c: any) => `[${c.src}] ${c.text}`).join('\n---\n') || '(ไม่มีความรู้ที่เกี่ยวข้อง)' };
  cache.delete(id); cache.set(id, { key, b }); if (cache.size > 20) cache.delete(cache.keys().next().value!); return b;
}

/* ---------- ชุดข้อมูล ---------- */
export const sets = async (db: Pool, u: string) => {
  const S = (await db.query('select d.*, p.published_at from qs_datasets d left join qs_public_datasets p on p.dataset_id = d.id where d.account_id = $1 order by d.updated_at desc', [u])).rows, by = new Map<string, Row[]>();
  // สรุปจำนวนจากแถวจริงทุกครั้ง ไม่เก็บตัวเลขซ้ำที่อาจไม่ตรง
  if (S.length) for (const r of (await db.query('select dataset_id, body, label, checked from qs_dataset_rows where dataset_id = any($1) order by dataset_id, n', [S.map((x) => x.id)])).rows) { if (!by.has(r.dataset_id)) by.set(r.dataset_id, []); by.get(r.dataset_id)!.push(['', r.label, r.checked ? 1 : 0]); }
  return S.map((d) => ({ id: d.id, name: d.name, desc: d.descr, from: d.origin, at: ms(d.updated_at), pubAt: ms(d.published_at), ...meta(by.get(d.id) ?? []) }));
};
export const allScopes = (a: Agent) => SCOPES(a) as string[];
export { ms };
