export const maxDuration = 60;
// แหล่งข้อมูลจริงของ Workspace: ลิงก์ (server อ่านให้) และ Webhook (ระบบภายนอกส่งเข้า)
import { randomBytes } from 'node:crypto';
import { json, guard, body, run } from '@/lib/http';
import { all, db, one } from '@/lib/db';
import { spaceOf, editOf } from '@/server/src/space';
// แหล่งข้อมูลเป็นของคนที่เชื่อม เก็บตาม id ที่คนนั้นเห็น (Workspace ร่วม = p_…) · ต้องเป็นสมาชิกพื้นที่นั้นจริงทุกครั้ง
import { readUrl } from '@/lib/fetchsafe';
export const GET = (req: Request) => run(async () => {
  const g = await guard(req); if (g.res) return g.res; const w = String(new URL(req.url).searchParams.get('ws') ?? ''); await spaceOf(db, g.user.id, w);
  const list = await all(`select s.id, s.kind, s.app, s.name, s.url, s.token, s.status, s.last_at, s.last_error, s.created_at, s.access,
    (select count(*)::int from eco_source_items i where i.source_id = s.id) as items,
    (select jsonb_array_length(t.extra->'tools') from eco_oauth_tokens t where t.source_id = s.id and t.extra ? 'mcp') as tools,
    (select json_build_object('title', i.title, 'body', left(i.body, 20000), 'at', i.at) from eco_source_items i where i.source_id = s.id order by i.at desc limit 1) as latest
    from eco_sources s where s.account_id = $1 and s.workspace_id = $2 order by s.created_at`, [g.user.id, w]);
  return json(list);
});
export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const b = await body(req), w = String(b.ws ?? ''); await editOf(db, g.user.id, w);
  const n = await one('select count(*)::int n from eco_sources where account_id = $1', [g.user.id]); if (n.n >= 50) return json({ error: 'เชื่อมได้สูงสุด 50 แหล่งต่อบัญชี' }, 400);
  const app = String(b.app ?? '').slice(0, 30), name = String(b.name ?? '').trim().slice(0, 80);
  if (b.kind === 'webhook') {
    const s = await one('insert into eco_sources (account_id, workspace_id, kind, app, name, token, status) values ($1,$2,$3,$4,$5,$6,$7) returning id', [g.user.id, w, 'webhook', app, name || app || 'Webhook', randomBytes(24).toString('base64url'), 'wait']);
    return json({ id: s.id });
  }
  if (b.kind === 'link') {
    const url = String(b.url ?? '').trim(); let got;
    try { got = await readUrl(url); } catch (e: any) { return json({ error: e.message ?? 'อ่านลิงก์ไม่ได้' }, 400); }
    const s = await one('insert into eco_sources (account_id, workspace_id, kind, app, name, url, status, last_at) values ($1,$2,$3,$4,$5,$6,$7, now()) returning id', [g.user.id, w, 'link', app || 'link', name || got.title || url, url, 'ok']);
    await one('insert into eco_source_items (source_id, title, body) values ($1,$2,$3) returning id', [s.id, got.title, got.text]);
    return json({ id: s.id, title: got.title, chars: got.text.length });
  }
  return json({ error: 'kind' }, 400);
});
