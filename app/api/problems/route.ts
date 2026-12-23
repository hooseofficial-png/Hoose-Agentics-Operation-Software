// ปัญหาจริงของ Workspace นี้ (การเชื่อมต่อ งาน AI งบ credits และการใส่รหัสยามผิด)
import { json, guard, run } from '@/lib/http';
import { db } from '@/lib/db';
import { problems } from '@/server/src/problems';
import { closeStale } from '@/server/src/batch';
export const maxDuration = 60;
export const GET = (req: Request) => run(async () => { const g = await guard(req); if (g.res) return g.res; await closeStale(db, process.env as any, g.user.id).catch((e) => console.error('[ai] ปิดงานค้างไม่ได้', e?.message)); return json(await problems(db, g.user, new URL(req.url).searchParams.get('ws'))); });
