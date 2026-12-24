export const maxDuration = 60;
// คนกดอนุมัติหรือไม่ทำ รายการที่เจ้าชมพูเสนอ · รับแค่ id และ Workspace ที่เปิดอยู่ สิ่งที่จะทำเป็นค่าที่ server เก็บไว้ตอนเสนอ
// saved / lost = หน้าจอแจ้งผลการแก้ใน Workspace หลังซิงก์ถึง server แล้ว
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { spaceOf } from '@/server/src/space';
import { decide } from '@/server/src/pilot';
import { link } from '@/lib/connect';
export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const { do: act, ws } = await body(req); if (!['ok', 'no', 'saved', 'lost'].includes(act) || typeof ws !== 'string') return json({ error: 'bad_request', say: 'เลือกอนุมัติหรือไม่ทำ' }, 400);
  return json(await decide(db, link, g.user.id, (await params).id, act, ws, (ws) => spaceOf(db, g.user.id, ws)));
});
