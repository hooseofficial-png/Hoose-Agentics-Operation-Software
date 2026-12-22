export const maxDuration = 60;
// ประชุมทุกฝ่าย: Claude รุ่นประหยัด (Haiku) จำลองการนำเสนอ ถามตอบ และความเสี่ยง · คนเป็นคนตัดสิน
import { json, guard, body, run } from '@/lib/http';
import { db, one } from '@/lib/db';
import { think } from '@/server/src/brain';
const str = (v: unknown, n: number) => String(v ?? '').slice(0, n);
export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const u = g.user, b = await body(req), rid = str(b.requestId, 64);
  if (!/^[\w-]{8,64}$/.test(rid) || !str(b.topic, 120).trim()) return json({ error: 'bad_request' }, 400);
  const ws = await one('select name from eco_workspaces where id = $1', [u.workspace]);
  const rooms = (Array.isArray(b.rooms) ? b.rooms : []).slice(0, 12).map((r: any) => ({ name: str(r?.name, 40), rep: str(r?.rep, 40), rules: r?.rules ? { text: str(r.rules.text, 300), from: r.rules.from, to: r.rules.to } : null, out: str(r?.out, 600) }));
  const r: any = await think(db, process.env as any, { requestId: u.id + ':' + rid, accountId: u.id, workspaceId: u.workspace, action: 'meet', text: 'หัวข้อประชุม: ' + str(b.topic, 120), context: { workspace: ws?.name, rooms } });
  return r.ok ? json(r.data) : json({ error: r.reason }, 400);
});
