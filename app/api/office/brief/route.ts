export const maxDuration = 60;
// วางโครงงานของห้องจาก Objective (Haiku ราคาถูก) · ไฟล์แนบเล็กๆ ส่งเป็นข้อความในบริบท
import { json, guard, body, run } from '@/lib/http';
import { db, one } from '@/lib/db';
import { think } from '@/server/src/brain';
const str = (v: unknown, n: number) => String(v ?? '').slice(0, n);
export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const u = g.user, b = await body(req), rid = str(b.requestId, 64);
  if (!/^[\w-]{8,64}$/.test(rid) || !str(b.objective, 300).trim()) return json({ error: 'bad_request' }, 400);
  const ws = await one('select name from eco_workspaces where id = $1', [u.workspace]);
  const agents = (Array.isArray(b.agents) ? b.agents : []).slice(0, 20).map((a: any) => ({ key: str(a?.key, 40), name: str(a?.name, 60), duty: str(a?.duty, 120) }));
  const files = (Array.isArray(b.files) ? b.files : []).slice(0, 5).map((f: any) => ({ name: str(f?.name, 80), text: str(f?.text, 3000) }));
  const r: any = await think(db, process.env as any, { requestId: u.id + ':' + rid, accountId: u.id, workspaceId: u.workspace, action: 'brief', text: 'Objective วันนี้: ' + str(b.objective, 300) + (b.prompt ? '\nคำกำชับของคน: ' + str(b.prompt, 1500) : ''), context: { workspace: ws?.name, room: str(b.room?.name, 60), agents, files } });
  return r.ok ? json(r.data) : json({ error: r.reason }, 400);
});
