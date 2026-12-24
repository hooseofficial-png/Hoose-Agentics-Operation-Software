// เจ้าของตัดสินว่าใบเสร็จของเจ้านี้นับอย่างไร · POST {key, rule: month|once|no|''} ('' = กลับไปยังไม่ตัดสิน)
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { setRule } from '@/server/src/receipts';
import { listSubs } from '@/server/src/subs';
import { mouseSees } from '@/server/src/mouse';
export const POST = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; await setRule(db, g.user.id, await body(req)); return json({ ...(await listSubs(db, g.user.id)), mouse: await mouseSees(db, g.user.id) }); });
