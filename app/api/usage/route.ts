import { json, guard } from '@/lib/http';
import { all, one } from '@/lib/db';
export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res; const u = g.user;
  const plan = await one('select p.id, p.name, p.price_thb, p.credits, a.credits_left, a.plan_until from eco_accounts a join eco_plans p on p.id = a.plan where a.id = $1', [u.id]);
  const calls = await all("select action, credits, status, at from eco_ai_calls where account_id = $1 order by at desc limit 30", [u.id]);
  const prices = await all('select id, credits from eco_ai_actions order by credits');
  const plans = await all("select id, name, price_thb, credits from eco_plans where id <> 'owner' order by credits");
  return json({ user: { email: u.email, name: u.name }, plan, calls, prices, plans });
}
