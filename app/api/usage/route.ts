import { json, guard } from '@/lib/http';
import { all, one } from '@/lib/db';
export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res; const u = g.user;
  const plan = await one('select p.id, p.name, p.price_thb, p.credits, a.credits_left, a.plan_until from eco_accounts a join eco_plans p on p.id = $2 where a.id = $1', [u.id, u.plan]);
  const calls = await all("select action, credits, status, at from eco_ai_calls where account_id = $1 order by at desc limit 30", [u.id]);
  // แยกตาม Workspace · null = งานเก่าก่อนมีการจับคู่ ระบุพื้นที่ไม่ได้
  const spaces = await all(`select w.name, count(*)::int as calls, sum(case when c.status = 'refunded' then 0 else c.credits end)::int as credits from eco_ai_calls c left join eco_space_map m on m.workspace_id = c.workspace_id left join eco_workspaces w on w.id = m.workspace_id where c.account_id = $1 and c.at >= date_trunc('month', now()) group by m.workspace_id, w.name order by 3 desc`, [u.id]);
  const prices = await all('select id, credits from eco_ai_actions order by credits');
  const plans = await all("select id, name, price_thb, credits from eco_plans where id <> 'owner' order by credits");
  return json({ user: { email: u.email, name: u.name }, plan, calls, spaces, prices, plans });
}
