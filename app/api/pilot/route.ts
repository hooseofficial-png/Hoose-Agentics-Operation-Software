// สิทธิ์ของเจ้าชมพู: Workspace นี้ และแอปที่ผู้ใช้เชื่อมไว้ในนั้น
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { spaceOf } from '@/server/src/space';
import { accessOf, appsOf, kindOf, setAccess } from '@/server/src/pilot';
export const GET = (req: Request) => run(async () => {
  const g = await guard(req); if (g.res) return g.res; const ws = String(new URL(req.url).searchParams.get('ws') ?? ''), at = await spaceOf(db, g.user.id, ws);
  const [access, apps] = await Promise.all([accessOf(db, g.user.id, at), appsOf(db, g.user.id, ws)]);
  return json({ access, canEdit: at.role !== 'view', apps: apps.map(({ tools, ...a }) => ({ ...a, reads: tools.filter((t) => kindOf(a.app, t) === 'read').length, writes: tools.filter((t) => kindOf(a.app, t) === 'write').length })) });
});
export const PATCH = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const b = await body(req); await setAccess(db, g.user.id, await spaceOf(db, g.user.id, b.ws), b.access); return json({ ok: true });
});
