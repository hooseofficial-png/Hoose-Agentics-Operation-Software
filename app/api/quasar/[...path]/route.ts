export const maxDuration = 60;
import { json, guard } from '@/lib/http';
import { db } from '@/lib/db';
import { handle } from '@/server/src/quasar/api';
async function run(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const w = req.method !== 'GET', g = await guard(req, w); if (g.res) return g.res;
  let b = {}; if (w) { const t = await req.text(); if (t) try { b = JSON.parse(t); if (!b || typeof b !== 'object' || Array.isArray(b)) throw 0; } catch { return json({ error: 'json', say: 'รูปแบบข้อมูลไม่ถูกต้อง' }, 400); } }
  const r = await handle(db, process.env as any, g.user, req.method, (await params).path, new URL(req.url).searchParams, b); return json(r.body, r.status);
}
export { run as GET, run as POST, run as PUT, run as DELETE };
