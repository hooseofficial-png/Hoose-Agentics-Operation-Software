export const maxDuration = 60;
// กลับมาจากหน้าอนุญาต: ตรวจ state → แลก token → เก็บแบบเข้ารหัส → ดึงข้อมูลชุดแรก → กลับหน้า Connect
import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { currentUser } from '@/lib/auth';
import { db, one } from '@/lib/db';
import { spaceOf } from '@/server/src/space';
import { open } from '@/lib/seal';
import { PROV, ready, allowed, tokenCall } from '@/lib/oauth';
import { saveTokens, pull } from '@/lib/connect';
import { mailbox } from '@/server/src/receipts';
type P = { params: Promise<{ p: string }> };
// Gmail กดจากกล่องค่าระบบบนหน้าภาพรวม จึงกลับไปที่นั่น
const back = (req: Request, q: string) => NextResponse.redirect(new URL((new URL(req.url).pathname.includes('/gmail/') ? '/Main.dc.html?' : '/Connect.dc.html?') + q, req.url));
export async function GET(req: Request, { params }: P) {
  const { p } = await params, q = new URL(req.url).searchParams, u = await currentUser(); if (!u) return NextResponse.redirect(new URL('/login', req.url));
  if (!PROV[p] || !ready(p) || !allowed(p, u.plan)) return back(req, 'err=setup');
  if (q.get('error')) return back(req, 'err=' + encodeURIComponent('ยกเลิกการอนุญาต ' + PROV[p].name));
  const st = await one("delete from eco_oauth_states where state_hash = $1 and created_at > now() - interval '10 minutes' returning *", [createHash('sha256').update(q.get('state') ?? '').digest('hex')]);
  if (!st || st.account_id !== u.id || st.provider !== p) return back(req, 'err=' + encodeURIComponent('คำขอหมดอายุ ลองกด Authorize ใหม่'));
  // ระหว่างไปหน้าอนุญาต อาจถูกเอาออกจาก Workspace แล้ว
  if (!(await spaceOf(db, u.id, st.workspace_id).catch((e: any) => { if (e.status) return null; throw e; }))) return back(req, 'err=' + encodeURIComponent('ไม่พบ Workspace นี้แล้ว'));
  const code = q.get('code') ?? ''; if (!code) return back(req, 'err=code');
  try {
    const j = await tokenCall(p, { grant_type: 'authorization_code', code, redirect_uri: new URL('/api/oauth/' + p + '/callback', req.url).toString(), ...(st.verifier_enc ? { code_verifier: open(st.verifier_enc) } : {}) });
    const n = await one('select count(*)::int n from eco_sources where account_id = $1', [u.id]); if (n.n >= 50) return back(req, 'err=' + encodeURIComponent('เชื่อมได้สูงสุด 50 แหล่งต่อบัญชี'));
    const s = await one("insert into eco_sources (account_id, workspace_id, kind, app, name, status) values ($1,$2,'oauth',$3,$4,'wait') returning id", [u.id, st.workspace_id, p, PROV[p].name]);
    await saveTokens(s.id, { ...j, team_id: j.team_id ?? q.get('teamId') });
    if (p === 'gmail') {
      // เชื่อมกล่องเดิมซ้ำ = ต่ออายุการอนุญาต ไม่ใช่กล่องใหม่
      try { const box = await mailbox(j.access_token); await db.query('update eco_sources set name = $2 where id = $1', [s.id, ('Gmail · ' + box).slice(0, 80)]); await db.query("delete from eco_sources where account_id = $1 and app = 'gmail' and name = $2 and id <> $3", [u.id, ('Gmail · ' + box).slice(0, 80), s.id]); await pull({ id: s.id, app: p }); }
      catch (e) { await db.query('delete from eco_sources where id = $1', [s.id]); throw e; }
      return back(req, 'ok=gmail');
    }
    const got = await pull({ id: s.id, app: p }).catch(() => null);
    const label = got && PROV[p].label ? await PROV[p].label!(got.t).catch(() => '') : '';
    if (label) await db.query('update eco_sources set name = $2 where id = $1', [s.id, (PROV[p].name + ' · ' + label).slice(0, 80)]);
    return back(req, 'ok=' + p);
  } catch (e: any) { return back(req, 'err=' + encodeURIComponent(String(e.message ?? 'เชื่อมไม่สำเร็จ').slice(0, 120))); }
}
