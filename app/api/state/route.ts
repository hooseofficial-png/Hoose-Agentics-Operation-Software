// ข้อมูล Workspace ทั้งหมดของบัญชี (รูปแบบเดียวกับต้นแบบ) + แพ็กเกจและ credits จริง
import { json, guard } from '@/lib/http';
import { db, one } from '@/lib/db';
export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res; const u = g.user;
  const lite = new URL(req.url).searchParams.has('lite');
  const s = lite ? null : await one('select data from eco_app_state where account_id = $1', [u.id]);
  const p = await one('select credits from eco_plans where id = $1', [u.plan]);
  const w = lite ? null : await one('select id, name from eco_workspaces where id = $1', [u.workspace]);
  return json({ data: s?.data ?? null, workspace: w, plan: u.plan, creditsLeft: u.credits_left, planCredits: p?.credits ?? 0, email: u.email, name: u.name });
}
async function save(req: Request) {
  const g = await guard(req, true); if (g.res) return g.res;
  const text = await req.text(); if (text.length > 6_000_000) return json({ error: 'too_big' }, 413);
  let b: any; try { b = JSON.parse(text); } catch { return json({ error: 'bad_json' }, 400); }
  if (!b?.data || typeof b.data !== 'object') return json({ error: 'bad_request' }, 400);
  await db.query('insert into eco_app_state (account_id, data, updated_at) values ($1, $2, now()) on conflict (account_id) do update set data = excluded.data, updated_at = now()', [g.user.id, JSON.stringify(b.data)]);
  return json({ ok: true });
}
export const PUT = save; export const POST = save;
