export const maxDuration = 60;
// วางโครงงานของห้องจาก Objective (Haiku · 1 credit) · 202 = มีคนสั่งอยู่แล้ว รับผลที่ /api/office/status
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { sorry } from '@/lib/aierr';
import { brief } from '@/server/src/office';
export const POST = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; const b = await body(req), r = await brief(db, process.env as any, g.user.id, b); if (!r.r) return json(r.job, 202); return 'reason' in r.r ? sorry(r.r.reason, g.user.trusted) : json({ ...r.job, data: r.r.data }); });
