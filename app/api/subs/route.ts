// ค่าระบบรายเดือนของบัญชี · GET ยอดเดือนนี้จากใบเสร็จที่ระบบอ่านเอง (อ่านอย่างเดียว)
import { json, guard, run } from '@/lib/http';
import { db } from '@/lib/db';
import { listSubs } from '@/server/src/subs';
import { mouseSees } from '@/server/src/mouse';
import { usdThb } from '@/server/src/fx';
export const dynamic = 'force-dynamic';
export const GET = (req: Request) => run(async () => { const g = await guard(req); if (g.res) return g.res; const s = await listSubs(db, g.user.id), usd = [s.total, s.paid, s.expected].some((m) => m.USD > 0);
  return json({ ...s, fx: usd ? await usdThb() : null, mouse: await mouseSees(db, g.user.id) }); });
