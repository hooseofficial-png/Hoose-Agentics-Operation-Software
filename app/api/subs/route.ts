// ค่าระบบรายเดือนของบัญชี · GET ยอดเดือนนี้จากใบเสร็จที่ระบบอ่านเอง (อ่านอย่างเดียว)
import { json, guard, run } from '@/lib/http';
import { db } from '@/lib/db';
import { listSubs } from '@/server/src/subs';
import { mouseSees } from '@/server/src/mouse';
export const dynamic = 'force-dynamic';
export const GET = (req: Request) => run(async () => { const g = await guard(req); if (g.res) return g.res; return json({ ...(await listSubs(db, g.user.id)), mouse: await mouseSees(db, g.user.id) }); });
