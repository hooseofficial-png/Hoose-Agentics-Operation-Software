export const maxDuration = 60;
import { json, guard, body, run } from '@/lib/http';
import { spaceOf, editOf } from '@/server/src/space';
import { db, all, one } from '@/lib/db';
import { think } from '@/server/src/brain';
type P = { params: Promise<{ id: string }> };
const mine = (id: string, ws: string) => /^[0-9a-f-]{36}$/.test(id) ? one('select id, name, current_round from eco_outcomes where id = $1 and workspace_id = $2', [id, ws]) : Promise.resolve(undefined);
export const GET = (req: Request, { params }: P) => run(async () => {
  const g = await guard(req); if (g.res) return g.res; const { id } = await params, at = await spaceOf(db, g.user.id, new URL(req.url).searchParams.get('ws')), o = await mine(id, at.id); if (!o) return json({ error: 'not_found' }, 404);
  return json({ ...o, rounds: await all('select round, why, body, at from eco_outcome_rounds where outcome_id = $1 order by round desc', [id]) });
});
// บอกให้แก้: ส่งผลงานรอบล่าสุดเป็นบริบท แล้วนำการแก้มาใช้เป็นรอบใหม่
export const POST = (req: Request, { params }: P) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const { id } = await params, b = await body(req), at = await editOf(db, g.user.id, b.ws), o = await mine(id, at.id); if (!o) return json({ error: 'not_found' }, 404);
  const text = String(b.text ?? '').slice(0, 2000), rid = String(b.requestId ?? ''); if (!/^[\w-]{8,64}$/.test(rid)) return json({ error: 'bad_request' }, 400);
  const last = await one('select body from eco_outcome_rounds where outcome_id = $1 order by round desc limit 1', [id]);
  const r: any = await think(db, process.env as any, { requestId: g.user.id + ':' + rid, accountId: g.user.id, workspaceId: at.id, action: 'fix', text, context: { work: last.body } });
  if (!r.ok) return json({ error: r.reason }, r.reason === 'credits' ? 402 : r.reason === 'plan' ? 403 : 502);
  const w = structuredClone(last.body); const secs: any[] = w.sections ?? [];
  for (const c of r.data.changes ?? []) { const i = Math.max(0, Math.min(secs.length, (c.at ?? 1) - 1)); if (c.do === 'replace' && secs[i]) secs[i] = c.section; else if (c.do === 'add') secs.splice(i + 1, 0, c.section); else if (c.do === 'remove' && secs[i]) secs.splice(i, 1); }
  w.sections = secs; const n = o.current_round + 1;
  await db.query('insert into eco_outcome_rounds (outcome_id, round, why, body) values ($1,$2,$3,$4)', [id, n, text.slice(0, 500) || 'แก้ไข', JSON.stringify(w)]);
  await db.query('update eco_outcomes set current_round = $2 where id = $1', [id, n]);
  return json({ ok: true, say: r.data.say, round: n, creditsLeft: r.creditsLeft });
});
