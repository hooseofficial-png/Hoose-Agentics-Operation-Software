export const maxDuration = 60;
// API ของ GHOLA: ใช้ session ของ GHOLA เท่านั้น · การเชื่อมเข้า QUARK อยู่ที่ /api/ghola-link
import { json, guard } from '@/lib/http';
import { gholaUser } from '@/lib/ghola';
import { db } from '@/lib/db';
import { handle } from '@/server/src/ghola/api';
async function run(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const w = req.method !== 'GET', g = await guard(req, w, gholaUser); if (g.res) return g.res;
  let b = {}; if (w) { const t = await req.text(); if (t) try { b = JSON.parse(t); if (!b || typeof b !== 'object' || Array.isArray(b)) throw 0; } catch { return json({ error: 'json', say: 'รูปแบบข้อมูลไม่ถูกต้อง' }, 400); } }
  const path = (await params).path; if (path[0] === 'links') return json({ error: 'not_found', say: 'ไม่พบหน้านี้' }, 404);
  const r = await handle(db, process.env as any, g.user, req.method, path, new URL(req.url).searchParams, b); return json(r.body, r.status);
}
export { run as GET, run as POST, run as PUT, run as DELETE };
