export const maxDuration = 60;
// ประชุมทุกฝ่าย (Haiku · 2 credits) · 202 = มีคนสั่งอยู่แล้ว รับผลที่ /api/office/status · Claude เสนอ คนตัดสิน
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { sorry } from '@/lib/aierr';
import { meet } from '@/server/src/office';
export const POST = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; const b = await body(req), r = await meet(db, process.env as any, g.user.id, b); if (!r.r) return json(r.job, 202); return 'reason' in r.r ? sorry(r.r.reason, g.user.trusted) : json({ ...r.job, data: r.r.data }); });
