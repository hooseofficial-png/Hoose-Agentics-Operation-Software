// ปัญหาจริงของ Workspace นี้ (การเชื่อมต่อ งาน AI งบ credits และการใส่รหัสยามผิด)
import { json, guard, run } from '@/lib/http';
import { db } from '@/lib/db';
import { problems } from '@/server/src/problems';
export const GET = (req: Request) => run(async () => { const g = await guard(req); if (g.res) return g.res; return json(await problems(db, g.user, new URL(req.url).searchParams.get('ws'))); });
