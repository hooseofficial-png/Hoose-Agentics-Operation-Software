export const maxDuration = 60;
// วางโครงงานของห้องจาก Objective (Haiku · 1 credit)
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { sorry } from '@/lib/aierr';
import { brief } from '@/server/src/office';
export const POST = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; const b = await body(req), r = await brief(db, process.env as any, g.user.id, b); return 'reason' in r ? sorry(r.reason, g.user.trusted) : json(r.data); });
