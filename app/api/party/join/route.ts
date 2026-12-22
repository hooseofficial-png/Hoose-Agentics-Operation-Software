// เข้าร่วม Workspace ด้วย Party Code
import { json, guard, body } from '@/lib/http';
import { db, one } from '@/lib/db';
import { sid, writeShared } from '@/lib/party';
export async function POST(req: Request) {
  const g = await guard(req, true); if (g.res) return g.res; const b = await body(req), code = String(b.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const recent = await one("select count(*)::int n from eco_party_members where member_id = $1 and joined_at > now() - interval '1 minute'", [g.user.id]); if (recent.n >= 5) return json({ error: 'ลองช้าลงหน่อย' }, 429);
  const p = code.length >= 6 ? await one('select * from eco_party where code = $1', [code]) : null;
  if (!p) { await new Promise((r) => setTimeout(r, 400)); return json({ error: 'ไม่พบ Party Code นี้ ตรวจรหัสอีกครั้ง' }, 404); }
  if (p.owner_id === g.user.id) return json({ error: 'นี่คือ Workspace ของคุณเอง' }, 400);
  const cur = await one('select 1 from eco_shared_space where owner_id = $1 and space_id = $2', [p.owner_id, p.space_id]);
  if (!cur) { const o = await one("select data->'spaces'->$2 as d from eco_app_state where account_id = $1", [p.owner_id, p.space_id]); if (!o?.d) return json({ error: 'Workspace นี้ไม่มีแล้ว' }, 404); await writeShared(p.owner_id, p.space_id, o.d, p.owner_id); }
  await db.query('insert into eco_party_members (owner_id, space_id, member_id) values ($1,$2,$3) on conflict do nothing', [p.owner_id, p.space_id, g.user.id]);
  const id = sid(p.owner_id, p.space_id);
  await db.query(`insert into eco_app_state (account_id, data) values ($1, $2) on conflict (account_id) do update set data = jsonb_set(eco_app_state.data, '{cur}', to_jsonb($3::text))`, [g.user.id, JSON.stringify({ cur: id, list: [], spaces: {} }), id]);
  return json({ ok: true, id, name: p.name });
}
