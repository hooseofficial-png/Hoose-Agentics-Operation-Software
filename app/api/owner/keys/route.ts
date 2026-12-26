// เฉพาะเจ้าของ: ดู เพิ่ม และถอน passkey · เปิดใช้และถอนต้องมีลายเซ็นของกุญแจแม่ session อย่างเดียวไม่พอ
import { json, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { ownerOnly } from '@/lib/owner';
import { limit } from '@/server/src/account';
import { overview, addStart, addFinish, activate, revoke, siteOf } from '@/server/src/ownerkey';
const site = (req: Request) => siteOf(req.headers.get('host'));
export const GET = (req: Request) => run(async () => { const g = await ownerOnly(req); return g.res ?? json(await overview(db, g.user.id, site(req))); });
export const POST = (req: Request) => run(async () => {
  const g = await ownerOnly(req, true); if (g.res) return g.res; const b: any = await body(req), me = g.user.id, at = site(req);
  await limit(db, 'okey', me, 60, 3600, 'ลองถี่เกินไป รอสักครู่แล้วลองใหม่');
  if (b.do === 'start') return json(await addStart(db, me, at));
  if (b.do === 'finish') return json(await addFinish(db, me, at, b), 201);
  if (b.do === 'activate') { await activate(db, me, at, b.key, b.sig); return json(await overview(db, me, at)); }
  if (b.do === 'revoke') { const r = await revoke(db, me, at, b.key, b.sig); return json(r.sign ? r : await overview(db, me, at)); }
  return json({ error: 'do', say: 'ไม่รู้จักคำสั่งนี้' }, 400);
});
