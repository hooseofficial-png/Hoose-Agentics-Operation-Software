// เข้าสู่ระบบ สมัคร และออกจาก GHOLA · ไม่แตะ session ของ QUARK
import { json, body, run } from '@/lib/http';
import { enter, join, sameOrigin } from '@/lib/auth';
import { gholaIn, gholaOut } from '@/lib/ghola';
export const POST = (req: Request) => run(async () => {
  if (!(await sameOrigin(req))) return json({ error: 'origin', say: 'คำขอไม่ได้มาจากเว็บนี้' }, 403);
  const b = await body(req);
  if (b.do === 'in') { await gholaIn(await enter(req, b)); return json({ ok: true }); }
  if (b.do !== 'up') return json({ error: 'do', say: 'ไม่รู้จักคำสั่งนี้' }, 400);
  const r = await join(req, b); await gholaIn(r.id); return json({ ok: true, mailed: r.mailed }, 201);
});
export async function DELETE(req: Request) { if (!(await sameOrigin(req))) return json({ error: 'origin', say: 'คำขอไม่ได้มาจากเว็บนี้' }, 403); await gholaOut(); return json({ ok: true }); }
