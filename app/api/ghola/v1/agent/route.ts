export const maxDuration = 60;
// เรียก agent จากแอปอื่นด้วย API Key · ไม่ใช้ cookie · CORS เปิดเฉพาะ key หน้าเว็บ และเฉพาะเว็บที่เจ้าของกำหนด
import { reply, safe, gholaDb, gholaEnv } from '@/lib/ghola';
import { handleKey } from '@/server/src/ghola/api';
const app = (v: string | null) => { try { return decodeURIComponent(v ?? ''); } catch { return ''; } };
const body = async (req: Request) => { const b = await req.json().catch(() => null); return b && typeof b === 'object' ? b : {}; };
const run = (req: Request) => safe(async () => {
  const h = req.headers, r = await handleKey(gholaDb(), gholaEnv(), req.method, h.get('authorization') ?? '', req.method === 'POST' ? await body(req) : {}, { origin: h.get('origin') ?? '', self: `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`, app: app(h.get('x-hoose-app')), once: h.get('idempotency-key') ?? '' }), o = reply(r.body, r.status);
  o.headers.set('vary', 'origin'); if (r.cors) o.headers.set('access-control-allow-origin', r.cors); return o;
});
// preflight ไม่มี key ติดมา จึงตอบกว้างได้ คำขอจริงยังตรวจ key และเว็บทุกครั้ง
export const OPTIONS = (req: Request) => new Response(null, { status: 204, headers: { 'access-control-allow-origin': req.headers.get('origin') ?? '*', 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'authorization, content-type, idempotency-key', 'access-control-max-age': '600', vary: 'origin' } });
export { run as GET, run as POST };
