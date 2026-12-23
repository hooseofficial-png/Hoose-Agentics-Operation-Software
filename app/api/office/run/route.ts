export const maxDuration = 60;
// อนุมัติห้องแล้ว: ส่งงานทั้งห้องเข้าคิว Batch (ลด 50%) · 202 = รับเข้าคิว ผลมาทีหลังที่ /api/office/status
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { sorry } from '@/lib/aierr';
import { start } from '@/server/src/office';
export const POST = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; const b = await body(req), r = await start(db, process.env as any, g.user.id, b); return 'reason' in r ? sorry(r.reason, g.user.trusted) : json({ id: b.requestId }, 202); });
