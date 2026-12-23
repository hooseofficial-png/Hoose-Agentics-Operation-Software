export const maxDuration = 60;
// ยกเลิกงานของห้องที่อยู่ในคิว · คืน credits เมื่อ Claude ยืนยันว่ายกเลิกแล้ว
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { SAY } from '@/lib/aierr';
import { cancel } from '@/server/src/office';
export const POST = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; const b = await body(req), r = await cancel(db, process.env as any, g.user.id, b.ws, b.requestId); return json(r.reason ? { ...r, say: SAY[r.reason] ?? 'ทำไม่สำเร็จ' } : r); });
