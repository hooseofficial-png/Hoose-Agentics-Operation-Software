// มีใครแก้ Workspace จากเครื่องอื่นไหม (ถามทุก 5 วินาที) · ส่งเฉพาะที่ใหม่กว่าที่เครื่องนี้มี
import { json, guard, run } from '@/lib/http';
import { db } from '@/lib/db';
import { changes } from '@/server/src/state';
export const GET = (req: Request) => run(async () => {
  const g = await guard(req); if (g.res) return g.res; let have: any = {}; try { have = JSON.parse(new URL(req.url).searchParams.get('have') ?? '{}'); } catch {}
  return json(await changes(db, g.user.id, have && typeof have === 'object' && !Array.isArray(have) ? have : {}));
});
