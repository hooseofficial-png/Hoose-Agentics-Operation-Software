// ค่าระบบรายเดือนของบัญชี · GET รายการและยอดเดือนนี้ · POST เพิ่มหรือแก้ · DELETE ?id=
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { listSubs, saveSub, dropSub } from '@/server/src/subs';
export const dynamic = 'force-dynamic';
export const GET = (req: Request) => run(async () => { const g = await guard(req); if (g.res) return g.res; return json(await listSubs(db, g.user.id)); });
export const POST = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; return json(await saveSub(db, g.user.id, await body(req))); });
export const DELETE = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; return json(await dropSub(db, g.user.id, new URL(req.url).searchParams.get('id'))); });
