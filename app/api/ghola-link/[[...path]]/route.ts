// เชื่อม Agent ภายนอกด้วย API key · QUARK เป็นผู้เรียก API เหมือนแอปทั่วไป (server/src/agentlink.ts)
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { canSeal } from '@/lib/seal';
import { agentApi } from '@/lib/agentapi';
import { check, link, links, unlink } from '@/server/src/agentlink';
import { limit } from '@/server/src/account';
type P = { params: Promise<{ path?: string[] }> };
const no = () => json({ error: 'not_found', say: 'ไม่พบหน้านี้' }, 404);
export const maxDuration = 30;
export const GET = (req: Request, { params }: P) => run(async () => { const g = await guard(req); if (g.res) return g.res; if ((await params).path?.length) return no(); return json(await links(db, g.user.id, agentApi(req))); });
export const POST = (req: Request, { params }: P) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const p = (await params).path ?? [], b = await body(req); if (p.length > 1 || (p[0] && p[0] !== 'check')) return no();
  if (!canSeal()) return json({ error: 'seal', say: 'ระบบเก็บ key ยังไม่พร้อม' }, 503); await limit(db, 'link_key', g.user.id, 30, 600);
  return p[0] ? json(await check(agentApi(req), b.key)) : json(await link(db, g.user.id, agentApi(req), b.key), 201);
});
export const DELETE = (req: Request, { params }: P) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; const p = (await params).path ?? []; if (p.length !== 1) return no(); return json(await unlink(db, g.user.id, p[0])); });
