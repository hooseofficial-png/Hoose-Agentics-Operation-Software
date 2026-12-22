import { json, guard, body } from '@/lib/http';
import { all, one } from '@/lib/db';
export async function GET(req: Request) { const g = await guard(req); if (g.res) return g.res; return json(await all('select id, name from eco_clients where workspace_id = $1 order by name', [g.user.workspace])); }
export async function POST(req: Request) {
  const g = await guard(req, true); if (g.res) return g.res; const name = String((await body(req)).name ?? '').trim().slice(0, 60);
  if (!name) return json({ error: 'ใส่ชื่อลูกค้า' }, 400);
  const c = await one('insert into eco_clients (workspace_id, name) values ($1,$2) on conflict (workspace_id, lower(name)) do update set name = excluded.name returning id, name', [g.user.workspace, name]);
  return json(c);
}
