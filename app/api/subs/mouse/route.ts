// เปิด/ปิดสิทธิ์ให้ผู้ช่วย Mouse เห็นยอด Subscription ของบัญชีนี้ · POST {on}
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { setMouse } from '@/server/src/mouse';
export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const on = (await body(req)).on;
  if (typeof on !== 'boolean') return json({ error: 'bad_request', say: 'ข้อมูลไม่ครบ' }, 400);
  await setMouse(db, g.user.id, on); return json({ mouse: on });
});
