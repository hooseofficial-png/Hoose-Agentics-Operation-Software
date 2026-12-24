export const maxDuration = 60;
// สั่ง AI จริง: ตรวจผู้ใช้ → สร้างบริบทจาก Pool ฝั่ง server → brain หัก credits และเรียก Claude
import { json, guard, body, run } from '@/lib/http';
import { db, all, one } from '@/lib/db';
import { think, type Action } from '@/server/src/brain';
import { pilot } from '@/server/src/pilot';
import { link } from '@/lib/connect';
import { AGENTS, ACTIONS } from '@/lib/agents';
import { forAi } from '@/server/src/files';
import { spaceOf, spaceOr, canEdit } from '@/server/src/space';
import { assetOf, keep, recall, claim, unclaim } from '@/server/src/outcomes';
import { closeStale } from '@/server/src/batch';
import { mouseSubs } from '@/server/src/mouse';
import { SAY, sorry } from '@/lib/aierr';
// งานที่หน้าแอปสั่งได้เพิ่มจากรายการคำสั่ง: แก้ผลงาน และงานที่อ่านไฟล์จริง
const MORE = ['fix', 'refine', 'deliver_ref', 'train', 'client_sum'], READS = ['deliver_ref', 'train', 'client_sum'];


export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const u = g.user;
  const b = await body(req), action = String(b.action ?? ''), text = String(b.text ?? '').slice(0, 8000), rid = String(b.requestId ?? '');
  // เจ้าชมพู: อ่าน Workspace และแอปที่เชื่อมตามสิทธิ์ แล้วเสนอการแก้ให้คนอนุมัติ (server/src/pilot.ts)
  if (action === 'pilot') { if (!/^[\w-]{8,64}$/.test(rid)) return json({ error: 'bad_request' }, 400); const ws = String(b.ws ?? ''), at = await spaceOf(db, u.id, ws), r: any = await pilot(db, process.env as any, link, { requestId: u.id + ':' + rid, accountId: u.id, ws, at, text, page: String(b.page ?? ''), history: b.history, crew: b.crew }); if (!r.ok) return sorry(r.reason, u.trusted); return json(r); }
  if (!(ACTIONS.some((a) => a.id === action) || MORE.includes(action)) || !/^[\w-]{8,64}$/.test(rid)) return json({ error: 'bad_request' }, 400);
  const asset = assetOf(action, b.asset), at = await spaceOr(db, u.id, b.ws); if (action !== 'ask') canEdit(at);
  const files = READS.includes(action) ? await forAi(db, u.id, b.files, at) : [];
  if (READS.includes(action) && !files.length) return json({ error: 'files', say: 'ยังไม่มีข้อมูลให้ Claude อ่าน' }, 400);
  const keys: string[] = Array.isArray(b.pool) ? b.pool.filter((k: unknown) => typeof k === 'string').slice(0, 12) : [];
  const clientIds: string[] = Array.isArray(b.clients) ? b.clients.filter((k: unknown) => typeof k === 'string').slice(0, 5) : [];
  const clients = clientIds.length ? await all('select name from eco_clients where workspace_id = $1 and id = any($2::uuid[])', [at.id, clientIds]) : [];
  const proto = b.proto && typeof b.proto === 'object' ? b.proto : null;
  const context = proto ? { workspace: at.name, ...proto } : { workspace: at.name, agents: AGENTS.filter((a) => keys.includes(a.key)).map(({ key, name, role, duty }) => ({ key, name, role, duty })), clients: clients.map((c) => c.name) };
  // ผู้ช่วย Mouse เห็นยอด Subscription เฉพาะเมื่อเจ้าของบัญชีเปิดสิทธิ์
  if (action === 'ask') { const subs = await mouseSubs(db, u.id, at); if (subs) Object.assign(context, { subscriptions: subs }); else delete (context as any).subscriptions; }
  if (['fix', 'refine'].includes(action) || asset || action === 'agent') await claim(db, at, u.id, b.item, u.id + ':' + rid);
  const r: any = await think(db, process.env as any, { requestId: u.id + ':' + rid, accountId: u.id, workspaceId: at.id, action: action as Exclude<Action, 'pilot'>, text, context, files });
  // ผลงานเก็บถาวรก่อนตอบ · เก็บไม่ได้ไม่ทำให้คนเสียผลงานที่จ่ายไปแล้ว (คำตอบยังอยู่ใน eco_ai_calls และหน้าจอ) จึงบอกกลับไปว่ายังไม่ได้เก็บ
  if (r.ok && asset) { const save = () => keep(db, { at, me: u.id, request: u.id + ':' + rid, action, asset, data: r.data, work: proto?.work }); r.kept = await save().catch(save).catch((e) => { console.error('[outcome]', e.message); return null; }) !== null; }
  if (!r.ok) await unclaim(db, u.id + ':' + rid);
  return r.ok ? json(r) : sorry(r.reason, u.trusted);
});

export const GET = (req: Request) => run(async () => {
  const g = await guard(req); if (g.res) return g.res;
  const id = new URL(req.url).searchParams.get('id') ?? ''; if (!/^[\w-]{8,64}$/.test(id)) return json({ error: 'bad_request' }, 400);
  const find = () => one('select status, reason, result, at from eco_ai_calls where id = $1 and account_id = $2', [g.user.id + ':' + id, g.user.id]);
  // งานค้างเกิน 10 นาที: ตรวจและปิดให้ก่อนตอบ ไม่ให้ผู้ใช้รอไม่จบหรือเสีย credits ฟรี
  let c = await find(); if (c?.status === 'open' && Date.now() - +new Date(c.at) > 600_000) { await closeStale(db, process.env as any, g.user.id); c = await find(); }
  if (c?.status === 'done' && !c.result) c.result = await recall(db, g.user.id + ':' + id);
  return c ? json({ status: c.status, data: c.result, ...(c.status === 'refunded' ? { say: SAY[c.reason] ?? 'ทำไม่สำเร็จ' } : {}) }) : json({ error: 'not_found' }, 404);
});
