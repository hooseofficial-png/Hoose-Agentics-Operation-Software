// บัญชีใหม่สร้าง Workspace แรกเอง (ว่างเปล่า ไม่มี Agents จนกว่าจะเปิดใช้)
import { json, guard, body } from '@/lib/http';
import { db, one } from '@/lib/db';
import { randomBytes } from 'node:crypto';
export async function POST(req: Request) {
  const g = await guard(req, true); if (g.res) return g.res; const b = await body(req);
  const name = String(b.name ?? '').trim().slice(0, 50), kind = ['บริษัท', 'ทีม', 'ส่วนตัว'].includes(b.kind) ? b.kind : 'บริษัท'; if (!name) return json({ error: 'ตั้งชื่อ Workspace ก่อน' }, 400);
  const have = await one('select data from eco_app_state where account_id = $1', [g.user.id]);
  const id = 'w' + randomBytes(5).toString('hex'), w = { id, name, kind };
  if (have?.data?.list?.length) await db.query("update eco_app_state set data = jsonb_set(jsonb_set(jsonb_set(data, '{list}', (data->'list') || $2::jsonb), array['spaces', $3::text], $4::jsonb), '{cur}', to_jsonb($3::text)) where account_id = $1", [g.user.id, JSON.stringify([w]), id, JSON.stringify({ fresh: true })]);
  else await db.query("insert into eco_app_state (account_id, data) values ($1, $2) on conflict (account_id) do update set data = jsonb_set(jsonb_set(jsonb_set(eco_app_state.data, '{list}', $3::jsonb), array['spaces', $4::text], $5::jsonb), '{cur}', to_jsonb($4::text))", [g.user.id, JSON.stringify({ cur: id, list: [w], spaces: { [id]: { fresh: true } } }), JSON.stringify([w]), id, JSON.stringify({ fresh: true })]);
  return json({ ok: true, id });
}
