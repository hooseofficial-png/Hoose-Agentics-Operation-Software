// กลับจาก Google: ตรวจ state → แลก code → อ่านอีเมลที่ Google ยืนยันแล้ว → เข้าสู่ระบบ หรือสมัครให้ถ้ายังไม่มีบัญชี
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { randomBytes } from 'node:crypto';
import { creds } from '@/lib/oauth';
import { one } from '@/lib/db';
import { signUp, startSession } from '@/lib/auth';
import { gholaIn } from '@/lib/ghola';
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, jar = await cookies(), st = jar.get('eco_g')?.value; const lab = jar.get('eco_n')?.value === 'ghola'; const back = (_: Request, e: string) => NextResponse.redirect(new URL((lab ? '/ghola' : '/login') + '?err=' + e, req.url)); jar.delete({ name: 'eco_g', path: '/api/auth/google' }); jar.delete({ name: 'eco_n', path: '/api/auth/google' });
  if (q.get('error')) return back(req, 'google_cancel');
  if (!st || st !== q.get('state') || !q.get('code')) return back(req, 'google_state');
  const c = creds('google'); if (!c.id) return back(req, 'google_off');
  try {
    const t = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: q.get('code')!, client_id: c.id, client_secret: c.secret, redirect_uri: new URL('/api/auth/google/callback', req.url).toString(), grant_type: 'authorization_code' }), signal: AbortSignal.timeout(10000) }).then((r) => r.json());
    if (!t.access_token) return back(req, 'google_token');
    const me = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: 'Bearer ' + t.access_token }, signal: AbortSignal.timeout(10000) }).then((r) => r.json());
    if (!me.email || me.email_verified !== true) return back(req, 'google_email');
    let u = await one('select id from eco_users where lower(email) = lower($1)', [me.email]), fresh = false;
    if (!u) { const id = await signUp(String(me.email).toLowerCase(), String(me.name ?? me.email.split('@')[0]).slice(0, 60), randomBytes(32).toString('base64url')); if (!id) return back(req, 'google_fail'); u = { id }; fresh = true; }
    if (lab) await gholaIn(u.id); else await startSession(u.id);
    if (lab) return NextResponse.redirect(new URL('/ghola', req.url));
    const has = await one('select 1 from eco_app_state where account_id = $1', [u.id]);
    return NextResponse.redirect(new URL(fresh || !has ? '/start' : '/Main.dc.html', req.url));
  } catch { return back(req, 'google_fail'); }
}
