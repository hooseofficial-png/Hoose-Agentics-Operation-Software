export const maxDuration = 60;
// เช็กผลงานของห้องจากคิว Batch
import { json, guard, run } from '@/lib/http';
import { db } from '@/lib/db';
import { collect } from '@/server/src/batch';
export const GET = (req: Request) => run(async () => {
  const g = await guard(req); if (g.res) return g.res; const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!/^[\w-]{8,64}$/.test(id)) return json({ error: 'bad_request' }, 400);
  return json(await collect(db, process.env as any, g.user.id + ':' + id, g.user.id));
});
