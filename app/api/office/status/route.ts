export const maxDuration = 60;
// ถามผลงานของห้องจากคิว · รับผลและคิดเงินจริงเมื่อ Claude ทำเสร็จ
import { json, guard, run } from '@/lib/http';
import { db } from '@/lib/db';
import { SAY } from '@/lib/aierr';
import { status } from '@/server/src/office';
export const GET = (req: Request) => run(async () => { const g = await guard(req); if (g.res) return g.res; const q = new URL(req.url).searchParams, r = await status(db, process.env as any, g.user.id, q.get('ws'), q.get('id')); return json(r.reason ? { ...r, say: r.say ?? SAY[r.reason] ?? 'ทำไม่สำเร็จ' } : r); });
