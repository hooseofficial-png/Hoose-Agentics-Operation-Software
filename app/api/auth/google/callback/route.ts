// กลับจาก Google: ตรวจ state → แลก code → อ่านอีเมลที่ Google ยืนยันแล้ว → เข้าสู่ระบบ หรือสมัครให้ถ้ายังไม่มีบัญชี
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { creds } from '@/lib/oauth';
import { HOME } from '@/lib/pages';
import { db, one } from '@/lib/db';
import { startSession } from '@/lib/auth';
import { REFUSED } from '@/lib/door';
import { googleUser } from '@/server/src/account';
import { Err } from '@/server/src/space';
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, jar = await cookies(), st = jar.get('eco_g')?.value; const lab = jar.get('eco_n')?.value === 'ghola'; const back = (_: Request, e: string) => NextResponse.redirect(new URL((lab ? '/ghola' : '/login') + '?err=' + e, req.url)); jar.delete({ name: 'eco_g', path: '/api/auth/google' }); jar.delete({ name: 'eco_n', path: '/api/auth/google' });
  if (q.get('error')) return back(req, 'google_cancel');
  if (!st || st !== q.get('state') || !q.get('code')) return back(req, 'google_state');
  const c = creds(lab ? 'ghola' : 'google'); if (!c.id) return back(req, 'google_off');
  try {
    const t = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: q.get('code')!, client_id: c.id, client_secret: c.secret, redirect_uri: new URL('/api/auth/google/callback', req.url).toString(), grant_type: 'authorization_code' }), signal: AbortSignal.timeout(10000) }).then((r) => r.json());
    if (!t.access_token) return back(req, 'google_token');
    const me = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: 'Bearer ' + t.access_token }, signal: AbortSignal.timeout(10000) }).then((r) => r.json());
    if (!me.email || me.email_verified !== true) return back(req, 'google_email');
    const u = await googleUser(db, { email: String(me.email), name: String(me.name ?? me.email.split('@')[0]).slice(0, 60) }, process.env.OWNER_EMAIL, lab);
    if (lab) { const { gholaIn } = await import('@/lib/ghola'); await gholaIn(u.id); return NextResponse.redirect(new URL('/ghola', req.url)); }
    await startSession(u.id);
    const has = await one('select 1 from eco_app_state where account_id = $1', [u.id]);
    return NextResponse.redirect(new URL((u.fresh || !has ? '/start' : HOME) + (u.reclaimed ? '?pw=off' : ''), req.url));
  } catch (e) { if (e instanceof Err && e.code === 'private') return NextResponse.redirect(new URL(REFUSED, req.url)); return back(req, e instanceof Err ? 'google_' + e.code : 'google_fail'); }
}
