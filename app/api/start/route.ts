// บัญชีใหม่สร้าง Workspace แรกเอง (ว่างเปล่า ไม่มี Agents จนกว่าจะเปิดใช้)
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { newSpace } from '@/server/src/state';
import { randomBytes } from 'node:crypto';
export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const b = await body(req);
  const name = String(b.name ?? '').trim().slice(0, 50), kind = ['บริษัท', 'ทีม', 'ส่วนตัว'].includes(b.kind) ? b.kind : 'บริษัท'; if (!name) return json({ error: 'name', say: 'ตั้งชื่อ Workspace ก่อน' }, 400);
  return json({ ok: true, id: await newSpace(db, g.user.id, 'w' + randomBytes(5).toString('hex'), name, kind) });
});
