export const maxDuration = 60;
export const dynamic = 'force-dynamic';
// สตรีมสด (Server-Sent Events) ของหน้าภาพรวม: แหล่งข้อมูลที่เชื่อม งาน AI และ credits · ส่งทุก 3 วินาทีเมื่อมีอะไรเปลี่ยน
// แอปที่ Authorize ไว้ ระบบดึงข้อมูลใหม่ให้เองทุก 2 นาทีระหว่างที่มีคนเปิดหน้านี้ · Webhook เข้ามาเห็นภายใน 3 วินาที
import { planOf } from '@/server/src/owner';
import { guard } from '@/lib/http';
import { stillIn } from '@/lib/auth';
import { all, one, db } from '@/lib/db';
import { pull } from '@/lib/connect';
import { spaceOf } from '@/server/src/space';
import { problems } from '@/server/src/problems';
async function snap(uid: string, w: string, id: string) {
  const sources = await all(`select s.id, s.kind, s.app, s.name, s.status, s.last_at, s.last_error,
    (select count(*)::int from eco_source_items i where i.source_id = s.id and i.at > now() - interval '24 hours') as today,
    (select json_build_object('title', i.title, 'body', left(i.body, 600), 'at', i.at) from eco_source_items i where i.source_id = s.id order by i.at desc, i.id desc limit 1) as latest
    from eco_sources s where s.account_id = $1 and s.workspace_id = $2 order by s.created_at`, [uid, w]);
  const ai = await one(`select count(*) filter (where at > date_trunc('day', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok')::int as today,
    count(*) filter (where status = 'open')::int as running,
    (select json_agg(x) from (select action, status, at from eco_ai_calls where account_id = $1 and workspace_id = $2 order by at desc limit 5) x) as recent
    from eco_ai_calls where account_id = $1 and workspace_id = $2`, [uid, id]);
  const acct = await one('select credits_left from eco_accounts where id = $1', [uid]), plan = (await planOf(db, uid)) ?? 'free';
  const bad = await problems(db, { id: uid, plan }, w).catch(() => []);
  return { sources, ai, credits: acct?.credits_left ?? 0, plan, bad: bad.length, top: bad.slice(0, 3) };
}
// ออกจาก Workspace หรือถูกเอาออกแล้ว = ไม่มีสิทธิ์อ่านต่อ · ฐานสะดุดชั่วคราวไม่นับ
const inside = (uid: string, w: string) => spaceOf(db, uid, w).then(() => true, (e: any) => { if (e.status) return false; throw e; });
export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res; const w = String(new URL(req.url).searchParams.get('ws') ?? ''); const at = await spaceOf(db, g.user.id, w).catch((e: any) => { if (e.status) return null; throw e; }); if (!at) return new Response('ws', { status: 404 });
  const uid = g.user.id, held = await stillIn(uid), enc = new TextEncoder(), t0 = Date.now(); let last = '', pulling = false;
  const stream = new ReadableStream({
    async start(c) {
      const send = (s: string) => { try { c.enqueue(enc.encode(s)); return true; } catch { return false; } };
      send('retry: 1500\n\n');
      while (Date.now() - t0 < 50_000 && !req.signal.aborted) {
        try {
          // ตรวจสิทธิ์ซ้ำทุกรอบ: ถอนสิทธิ์หรือออกจากระบบแล้วต้องหยุดส่งทันที ไม่ใช่รอครบ 50 วินาที
          if (!(await held()) || !(await inside(uid, w))) break;
          const d = await snap(uid, w, at.id), j = JSON.stringify(d);
          if (j !== last) { last = j; if (!send('data: ' + j + '\n\n')) break; } else if (!send(': ping\n\n')) break;
          // แอปที่ Authorize ไว้และข้อมูลเก่ากว่า 2 นาที: ดึงใหม่ทีละอัน ไม่ให้หน้าค้าง
          const old = d.sources.find((s: any) => s.kind === 'oauth' && s.app !== 'gmail' && s.status !== 'error' && (!s.last_at || Date.now() - new Date(s.last_at).getTime() > 120_000));
          if (old && !pulling) { pulling = true; pull({ id: old.id, app: old.app }).catch(() => {}).finally(() => { pulling = false; }); }
        } catch { if (!send(': err\n\n')) break; }
        await new Promise((r) => setTimeout(r, 3000));
      }
      try { c.close(); } catch {}
    },
  });
  return new Response(stream, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' } });
}
