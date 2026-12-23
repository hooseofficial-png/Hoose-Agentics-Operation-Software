// เริ่ม Authorize: ส่งผู้ใช้ไปหน้าอนุญาตของระบบนั้น · state กันการปลอมคำขอ และหมดอายุใน 10 นาที
import { NextResponse } from 'next/server';
import { createHash, randomBytes } from 'node:crypto';
import { currentUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { spaceOf } from '@/server/src/space';
import { canSeal, seal } from '@/lib/seal';
import { PROV, ready, allowed, authUrl, pkcePair } from '@/lib/oauth';
type P = { params: Promise<{ p: string }> };
const back = (req: Request, q: string) => NextResponse.redirect(new URL('/Connect.dc.html?' + q, req.url));
export async function GET(req: Request, { params }: P) {
  const { p } = await params, u = await currentUser(); if (!u) return NextResponse.redirect(new URL('/login', req.url));
  if (!PROV[p]) return back(req, 'err=' + encodeURIComponent('ไม่รู้จักระบบนี้'));
  if (!ready(p) || !canSeal() || !allowed(p, u.plan)) return back(req, 'err=' + encodeURIComponent(PROV[p].name + ' ยังไม่ได้ตั้งค่าการเชื่อม'));
  const ws = new URL(req.url).searchParams.get('ws') ?? ''; const at = await spaceOf(db, u.id, ws).catch((e: any) => { if (e.status) return null; throw e; }); if (!at) return back(req, 'err=' + encodeURIComponent('ไม่พบ Workspace นี้ เปิดหน้าใหม่แล้วลองอีกครั้ง'));
  const state = randomBytes(24).toString('base64url'), pk = PROV[p].pkce ? pkcePair() : null;
  await db.query("delete from eco_oauth_states where created_at < now() - interval '10 minutes'");
  await db.query('insert into eco_oauth_states (state_hash, account_id, workspace_id, provider, verifier_enc) values ($1,$2,$3,$4,$5)', [createHash('sha256').update(state).digest('hex'), u.id, ws, p, pk ? seal(pk.verifier) : null]);
  return NextResponse.redirect(authUrl(p, new URL('/api/oauth/' + p + '/callback', req.url).toString(), state, pk?.challenge));
}
