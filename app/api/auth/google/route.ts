// เข้าสู่ระบบด้วย Google: ส่งไปหน้าเลือกบัญชี Google · state เก็บใน cookie กันคำขอปลอม
import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { creds } from '@/lib/oauth';
export async function GET(req: Request) {
  const lab = new URL(req.url).searchParams.get('next') === 'ghola', c = creds(lab ? 'ghola' : 'google'); if (!c.id || !c.secret) return NextResponse.redirect(new URL((lab ? '/ghola' : '/login') + '?err=google_off', req.url));
  const state = randomBytes(24).toString('base64url'), u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.searchParams.set('client_id', c.id); u.searchParams.set('redirect_uri', new URL('/api/auth/google/callback', req.url).toString()); u.searchParams.set('response_type', 'code'); u.searchParams.set('scope', 'openid email profile'); u.searchParams.set('state', state); u.searchParams.set('prompt', 'select_account');
  const r = NextResponse.redirect(u.toString()); r.cookies.set('eco_g', state, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/auth/google', maxAge: 600 });
  if (lab) r.cookies.set('eco_n', 'ghola', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/auth/google', maxAge: 600 }); else r.cookies.delete({ name: 'eco_n', path: '/api/auth/google' });
  return r;
}
