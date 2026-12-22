import { json, guard, body } from '@/lib/http';
import { all, one } from '@/lib/db';
export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res;
  return json(await all(`select o.id, o.name, o.current_round as round, o.created_at, c.name as client from eco_outcomes o left join eco_clients c on c.id = o.client_id where o.workspace_id = $1 order by o.created_at desc limit 100`, [g.user.workspace]));
}
// บันทึกผลงานจากคำตอบ deliver ลง Library
export async function POST(req: Request) {
  const g = await guard(req, true); if (g.res) return g.res; const b = await body(req), w = b.work;
  if (!w || typeof w.name !== 'string' || !Array.isArray(w.sections)) return json({ error: 'bad_request' }, 400);
  const client = typeof w.client === 'string' && w.client.trim() ? await one('select id from eco_clients where workspace_id = $1 and lower(name) = lower($2)', [g.user.workspace, w.client.trim()]) : null;
  const o = await one("insert into eco_outcomes (workspace_id, client_id, kind, name, created_by) values ($1,$2,'deck',$3,$4) returning id", [g.user.workspace, client?.id ?? null, w.name.slice(0, 120), g.user.id]);
  await one("insert into eco_outcome_rounds (outcome_id, round, why, body) values ($1, 1, 'รอบแรก', $2)", [o.id, JSON.stringify(w)]);
  return json({ id: o.id });
}
