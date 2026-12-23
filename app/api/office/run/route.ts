export const maxDuration = 60;
// อนุมัติห้องแล้ว: ส่งงานทั้งห้องเข้าคิว Batch (ลด 50%) · คืน id ไว้เช็กผล
import { json, guard, body, run } from '@/lib/http';
import { db, one } from '@/lib/db';
import { submitRun } from '@/server/src/batch';
const str = (v: unknown, n: number) => String(v ?? '').slice(0, n);
export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const u = g.user, b = await body(req), rid = str(b.requestId, 64);
  if (!/^[\w-]{8,64}$/.test(rid) || !str(b.objective, 300).trim()) return json({ error: 'bad_request' }, 400);
  const ws = await one('select name from eco_workspaces where id = $1', [u.workspace]);
  const files = (Array.isArray(b.files) ? b.files : []).slice(0, 5).map((f: any) => ({ name: str(f?.name, 80), text: str(f?.text, 20000) }));
  const r = await submitRun(db, process.env as any, { requestId: u.id + ':' + rid, accountId: u.id, workspaceId: u.workspace, text: 'ทำงานของห้อง ' + str(b.room?.name, 60) + ' ให้ Objective นี้สำเร็จ: ' + str(b.objective, 300) + (b.prompt ? '\nคำกำชับของคน: ' + str(b.prompt, 1500) : ''), context: { workspace: ws?.name, room: str(b.room?.name, 60), outline: b.outline ?? null }, files });
  return r.ok ? json({ id: rid }) : json({ error: (r as any).reason }, 400);
});
