// ข้อมูล Workspace ทั้งหมดของบัญชี (รูปแบบเดียวกับต้นแบบ) + Workspace ที่เข้าร่วมด้วย Party Code + แพ็กเกจและ credits จริง
import { json, guard } from '@/lib/http';
import { one } from '@/lib/db';
import { joined, hosted, sid, saveBlob } from '@/lib/party';
export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res; const u = g.user;
  const lite = new URL(req.url).searchParams.has('lite');
  const s = lite ? null : await one('select data from eco_app_state where account_id = $1', [u.id]);
  const p = await one('select credits from eco_plans where id = $1', [u.plan]);
  const shared = lite ? [] : (await joined(u.id)).filter((m) => m.data).map((m) => ({ id: sid(m.owner_id, m.space_id), name: m.name || 'Workspace ร่วม', owner: m.owner_name, data: m.data, ver: m.ver }));
  const vers = lite ? [] : (await hosted(u.id)).map((h) => ({ id: h.space_id, ver: h.ver ?? 0 }));
  return json({ data: s?.data ?? null, shared, vers, plan: u.plan, creditsLeft: u.credits_left, planCredits: p?.credits ?? 0, email: u.email, name: u.name, trusted: u.trusted });
}
async function save(req: Request) {
  const g = await guard(req, true); if (g.res) return g.res;
  const text = await req.text(); if (text.length > 6_000_000) return json({ error: 'too_big' }, 413);
  let b: any; try { b = JSON.parse(text); } catch { return json({ error: 'bad_json' }, 400); }
  if (!b?.data || typeof b.data !== 'object') return json({ error: 'bad_request' }, 400);
  await saveBlob(g.user.id, b.data, b.vers && typeof b.vers === 'object' ? b.vers : {});
  return json({ ok: true });
}
export const PUT = save; export const POST = save;
