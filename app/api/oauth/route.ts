// ระบบไหนพร้อมให้กด Authorize แล้วบ้าง · เจ้าของเห็น Callback URL ที่ต้องใส่ตอนลงทะเบียนแอป
import { json, guard } from '@/lib/http';
import { canSeal } from '@/lib/seal';
import { PROV, ready, allowed } from '@/lib/oauth';
export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res; const owner = g.user.plan === 'owner', base = new URL(req.url).origin;
  return json({ owner, seal: canSeal(), apps: Object.fromEntries(Object.entries(PROV).filter(([k]) => allowed(k, g.user.plan)).map(([k, v]) => [k, { ready: ready(k) && canSeal() && allowed(k, g.user.plan), ...(owner ? { console: v.console, callback: base + '/api/oauth/' + k + '/callback', ...(k === 'google' ? { login: base + '/api/auth/google/callback' } : {}), env: 'OAUTH_' + k.toUpperCase() + '_ID / OAUTH_' + k.toUpperCase() + '_SECRET' + (k === 'vercel' ? ' / OAUTH_VERCEL_SLUG' : k === 'google' ? ' / OAUTH_GOOGLE_CONNECT=1 (หลัง Google ตรวจแอปแล้ว)' : '') } : {}) }])) });
}
