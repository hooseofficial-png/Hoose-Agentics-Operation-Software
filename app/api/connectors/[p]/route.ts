// กด "+" ที่หน้า Connect: ลงทะเบียนกับผู้ให้บริการแล้วพาไปหน้าอนุญาต · state หมดอายุใน 10 นาที ใช้ครั้งเดียว
import { NextResponse } from 'next/server';
import { createHash, randomBytes } from 'node:crypto';
import { currentUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { editOf } from '@/server/src/space';
import { canSeal, seal } from '@/lib/seal';
import { MCP, begin } from '@/lib/mcp';
export const maxDuration = 60;
type P = { params: Promise<{ p: string }> };
// ?from=start = กดจากหน้าเริ่มใช้งาน เสร็จแล้วกลับไปที่นั่น
const back = (req: Request, say: string) => NextResponse.redirect(new URL((new URL(req.url).searchParams.get('from') === 'start' ? '/start?step=connect&err=' : '/Connect.dc.html?err=') + encodeURIComponent(say), req.url));
export async function GET(req: Request, { params }: P) {
  const { p } = await params, u = await currentUser(); if (!u) return NextResponse.redirect(new URL('/login', req.url));
  if (!Object.hasOwn(MCP, p)) return back(req, 'ไม่รู้จักระบบนี้');
  if (!canSeal()) return back(req, 'ระบบยังเก็บการอนุญาตแบบเข้ารหัสไม่ได้');
  const ws = new URL(req.url).searchParams.get('ws') ?? ''; if (!(await editOf(db, u.id, ws).catch((e: any) => { if (e.status) return null; throw e; }))) return back(req, 'ไม่พบ Workspace นี้ เปิดหน้าใหม่แล้วลองอีกครั้ง');
  await db.query("delete from eco_oauth_states where created_at < now() - interval '10 minutes'");
  // กันกดรัว: ผู้ให้บริการจะได้ไม่ถูกยิงลงทะเบียนไม่จำกัด
  const busy = (await db.query('select count(*)::int n from eco_oauth_states where account_id = $1', [u.id])).rows[0].n; if (busy >= 10) return back(req, 'กดเชื่อมถี่เกินไป รอสักครู่แล้วลองใหม่');
  const state = randomBytes(24).toString('base64url');
  try {
    const got = await begin(MCP[p].url, new URL('/api/connectors/callback', req.url).toString(), state);
    await db.query('insert into eco_oauth_states (state_hash, account_id, workspace_id, provider, verifier_enc) values ($1,$2,$3,$4,$5)', [createHash('sha256').update(state).digest('hex'), u.id, ws, p, seal(JSON.stringify({ verifier: got.verifier, client: got.client, ...(new URL(req.url).searchParams.get('from') === 'start' ? { from: 'start' } : {}) }))]);
    return NextResponse.redirect(got.location);
  } catch (e: any) { console.error('[connector]', p, e?.message); return back(req, MCP[p].name + ': ' + String(e.message ?? 'เชื่อมไม่สำเร็จ').slice(0, 120)); }
}
