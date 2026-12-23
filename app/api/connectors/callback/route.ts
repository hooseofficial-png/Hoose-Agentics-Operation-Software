// กลับจากหน้าอนุญาต: ตรวจ state → แลก token → เก็บเข้ารหัส → ลองคุยกับผู้ให้บริการจริงหนึ่งครั้ง
import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { currentUser } from '@/lib/auth';
import { db, one } from '@/lib/db';
import { spaceOf } from '@/server/src/space';
import { open } from '@/lib/seal';
import { MCP, exchange } from '@/lib/mcp';
import { saveMcp, pull } from '@/lib/connect';
export const maxDuration = 60;
const back = (req: Request, q: string) => NextResponse.redirect(new URL('/Connect.dc.html?' + q, req.url));
const fail = (req: Request, say: string) => back(req, 'err=' + encodeURIComponent(say));
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, u = await currentUser(); if (!u) return NextResponse.redirect(new URL('/login', req.url));
  const st = await one("delete from eco_oauth_states where state_hash = $1 and created_at > now() - interval '10 minutes' returning *", [createHash('sha256').update(q.get('state') ?? '').digest('hex')]);
  if (!st || st.account_id !== u.id || !Object.hasOwn(MCP, st.provider)) return fail(req, 'คำขอหมดอายุ ลองกดเชื่อมใหม่');
  const name = MCP[st.provider].name;
  if (q.get('error') || !q.get('code')) return fail(req, 'ยกเลิกการอนุญาต ' + name);
  // ระหว่างไปหน้าอนุญาต อาจถูกเอาออกจาก Workspace แล้ว
  if (!(await spaceOf(db, u.id, st.workspace_id).catch((e: any) => { if (e.status) return null; throw e; }))) return fail(req, 'ไม่พบ Workspace นี้แล้ว');
  try {
    const { verifier, client } = JSON.parse(open(st.verifier_enc)), tokens = await exchange(client, q.get('code')!, verifier);
    const n = await one('select count(*)::int n from eco_sources where account_id = $1', [u.id]); if (n.n >= 50) return fail(req, 'เชื่อมได้สูงสุด 50 แหล่งต่อบัญชี');
    const s = await one("insert into eco_sources (account_id, workspace_id, kind, app, name, status) values ($1,$2,'oauth',$3,$4,'wait') returning id", [u.id, st.workspace_id, st.provider, name]);
    await saveMcp(s.id, client, tokens);
    await pull({ id: s.id, app: st.provider }).catch(() => null);
    const now = await one('select status, last_error from eco_sources where id = $1', [s.id]);
    return now.status === 'ok' ? back(req, 'ok=' + st.provider) : fail(req, name + ': ' + (now.last_error ?? 'เชื่อมไม่สำเร็จ'));
  } catch (e: any) { console.error('[connector]', st.provider, e?.message); return fail(req, name + ': ' + String(e.message ?? 'เชื่อมไม่สำเร็จ').slice(0, 120)); }
}
