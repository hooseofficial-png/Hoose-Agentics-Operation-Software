// ผลงานของ Workspace · ?ws= หรือ {ws} · &asset= ประวัติของชิ้นนั้น · &round= เนื้อหาของรอบนั้น
import { json, guard, body, run } from '@/lib/http';
import { all, db, one } from '@/lib/db';
import { spaceOf, editOf } from '@/server/src/space';
import { rounds, round, drop } from '@/server/src/outcomes';
export const GET = (req: Request) => run(async () => {
  const g = await guard(req); if (g.res) return g.res; const p = new URL(req.url).searchParams, ws = p.get('ws'), asset = p.get('asset');
  if (asset !== null) return json(p.has('round') ? await round(db, g.user.id, ws, asset, p.get('round')) : { rounds: await rounds(db, g.user.id, ws, asset) });
  const at = await spaceOf(db, g.user.id, ws);
  return json(await all(`select o.id, o.asset_id as asset, o.name, o.current_round as round, o.created_at, c.name as client from eco_outcomes o left join eco_clients c on c.id = o.client_id where o.workspace_id = $1 order by o.created_at desc limit 100`, [at.id]));
});
// บันทึกผลงานจากคำตอบ deliver ลง Library
export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const b = await body(req), w = b.work;
  if (!w || typeof w.name !== 'string' || !Array.isArray(w.sections)) return json({ error: 'bad_request' }, 400); const at = await editOf(db, g.user.id, b.ws);
  const client = typeof w.client === 'string' && w.client.trim() ? await one('select id from eco_clients where workspace_id = $1 and lower(name) = lower($2)', [at.id, w.client.trim()]) : null;
  const o = await one("insert into eco_outcomes (workspace_id, client_id, kind, name, created_by) values ($1,$2,'deck',$3,$4) returning id", [at.id, client?.id ?? null, w.name.slice(0, 120), g.user.id]);
  await one("insert into eco_outcome_rounds (outcome_id, round, why, body) values ($1, 1, 'รอบแรก', $2)", [o.id, JSON.stringify(w)]);
  return json({ id: o.id });
});
export const DELETE = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; const p = new URL(req.url).searchParams; return json(await drop(db, g.user.id, p.get('ws'), p.get('asset'))); });
