// จุดเดียวที่ QUARK คุยกับ GHOLA: เชื่อม agent ด้วย API Key · ใช้ session ของ QUARK
import { json, guard, body } from '@/lib/http';
import { db } from '@/lib/db';
import { handle } from '@/server/src/ghola/api';
async function run(req: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const w = req.method !== 'GET', g = await guard(req, w); if (g.res) return g.res;
  const r = await handle(db, process.env as any, g.user, req.method, ['links', ...((await params).path ?? [])], undefined, w ? await body(req) : {}); return json(r.body, r.status);
}
export { run as GET, run as POST };
