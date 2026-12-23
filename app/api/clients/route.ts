// ลูกค้าของ Workspace · ?ws= หรือ {ws}
import { json, guard, body, run } from '@/lib/http';
import { all, db, one } from '@/lib/db';
import { spaceOf, editOf } from '@/server/src/space';
export const GET = (req: Request) => run(async () => { const g = await guard(req); if (g.res) return g.res; const w = await spaceOf(db, g.user.id, new URL(req.url).searchParams.get('ws')); return json(await all('select id, name from eco_clients where workspace_id = $1 order by name', [w.id])); });
export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const b = await body(req), name = String(b.name ?? '').trim().slice(0, 60);
  if (!name) return json({ error: 'name', say: 'ใส่ชื่อลูกค้า' }, 400); const w = await editOf(db, g.user.id, b.ws);
  return json(await one('insert into eco_clients (workspace_id, name) values ($1,$2) on conflict (workspace_id, lower(name)) do update set name = excluded.name returning id, name', [w.id, name]));
});
