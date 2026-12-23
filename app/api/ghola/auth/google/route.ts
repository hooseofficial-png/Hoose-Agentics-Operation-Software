// เข้า GHOLA ด้วย Google client ของ GHOLA เอง
import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
export async function GET(req: Request) {
  const id = process.env.OAUTH_GHOLA_ID?.trim(); if (!id || !process.env.OAUTH_GHOLA_SECRET || !process.env.GHOLA_DATABASE_URL) return NextResponse.redirect(new URL('/ghola?err=google_off', req.url));
  const state = randomBytes(24).toString('base64url'), u = new URL('https://accounts.google.com/o/oauth2/v2/auth'); for (const [k, v] of Object.entries({ client_id: id, redirect_uri: new URL('/api/ghola/auth/google/callback', req.url).toString(), response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' })) u.searchParams.set(k, v);
  const r = NextResponse.redirect(u.toString()); r.cookies.set('ghola_g', state, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/ghola/auth/google', maxAge: 600 }); return r;
}
