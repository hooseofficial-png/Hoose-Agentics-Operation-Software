// ระบบไหนพร้อมให้กด Authorize แล้วบ้าง · เจ้าของเห็น Callback URL ที่ต้องใส่ตอนลงทะเบียนแอป
import { json, guard } from '@/lib/http';
import { canSeal } from '@/lib/seal';
import { PROV, ready, creds } from '@/lib/oauth';
export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res; const owner = g.user.plan === 'owner', base = new URL(req.url).origin;
  const seal = canSeal();
  const missing = (k: string) => {
    const c = creds(k);
    return [
      !seal && 'ยังตั้งค่าการจัดเก็บโทเคนไม่ครบ',
      !c.id && 'ขาด Client ID',
      !c.secret && 'ขาด Client Secret',
      k === 'google' && process.env.OAUTH_GOOGLE_CONNECT !== '1' && 'ยังไม่ได้เปิด Drive/Calendar หลังการตรวจของ Google',
      k === 'vercel' && !process.env.OAUTH_VERCEL_SLUG && 'ขาด Vercel slug',
    ].filter(Boolean);
  };
  return json({ seal, apps: Object.fromEntries(Object.entries(PROV).map(([k, v]) => [k, { ready: ready(k) && seal, ...(owner ? { missing: missing(k), console: v.console, callback: base + '/api/oauth/' + k + '/callback', ...(k === 'google' ? { login: base + '/api/auth/google/callback' } : {}), env: 'OAUTH_' + k.toUpperCase() + '_ID / OAUTH_' + k.toUpperCase() + '_SECRET' + (k === 'vercel' ? ' / OAUTH_VERCEL_SLUG' : k === 'google' ? ' / OAUTH_GOOGLE_CONNECT=1 (หลัง Google ตรวจแอปแล้ว)' : '') } : {}) }])) });
}
