export const maxDuration = 60;
// API ของ GHOLA: session และฐานของ GHOLA เท่านั้น
import { reply, safe, fromSelf, gholaDb, gholaEnv, gholaUser } from '@/lib/ghola';
import { handle } from '@/server/src/ghola/api';
const run = (req: Request, { params }: { params: Promise<{ path: string[] }> }) => safe(async () => {
  const w = req.method !== 'GET'; if (w) await fromSelf(req); const u = await gholaUser();
  let b = {}; if (w) { const t = await req.text(); if (t) try { b = JSON.parse(t); if (!b || typeof b !== 'object' || Array.isArray(b)) throw 0; } catch { return reply({ error: 'json', say: 'รูปแบบข้อมูลไม่ถูกต้อง' }, 400); } }
  const r = await handle(gholaDb(), gholaEnv(), u, req.method, (await params).path, new URL(req.url).searchParams, b); return reply(r.body, r.status);
});
export { run as GET, run as POST, run as PUT, run as DELETE };
