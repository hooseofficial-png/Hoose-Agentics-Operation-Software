export const maxDuration = 60;
// สั่ง AI จริง: ตรวจผู้ใช้ → สร้างบริบทจาก Pool ฝั่ง server → brain หัก credits และเรียก Claude
import { json, guard, body, run } from '@/lib/http';
import { db, all, one } from '@/lib/db';
import { think, type Action } from '@/server/src/brain';
import { AGENTS, ACTIONS } from '@/lib/agents';
import { forAi } from '@/server/src/files';
import { spaceOr } from '@/server/src/space';
import { brainFor } from '@/server/src/ghola/api';
import { closeStale } from '@/server/src/batch';
import { SAY, sorry } from '@/lib/aierr';
// งานที่หน้าแอปสั่งได้เพิ่มจากรายการคำสั่ง: แก้ผลงาน และงานที่อ่านไฟล์จริง
const MORE = ['fix', 'refine', 'deliver_ref', 'train', 'client_sum'], READS = ['deliver_ref', 'train', 'client_sum'];


export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const u = g.user;
  const b = await body(req), action = String(b.action ?? ''), text = String(b.text ?? '').slice(0, 8000), rid = String(b.requestId ?? '');
  if (!(ACTIONS.some((a) => a.id === action) || MORE.includes(action)) || !/^[\w-]{8,64}$/.test(rid)) return json({ error: 'bad_request' }, 400);
  const at = await spaceOr(db, u.id, b.ws), here = at.name;
  const files = READS.includes(action) ? await forAi(db, u.id, b.files, at) : [];
  if (READS.includes(action) && !files.length) return json({ error: 'files', say: 'ยังไม่มีข้อมูลให้ Claude อ่าน' }, 400);
  const keys: string[] = Array.isArray(b.pool) ? b.pool.filter((k: unknown) => typeof k === 'string').slice(0, 12) : [];
  const clientIds: string[] = Array.isArray(b.clients) ? b.clients.filter((k: unknown) => typeof k === 'string').slice(0, 5) : [];
  const clients = clientIds.length ? await all('select name from eco_clients where workspace_id = $1 and id = any($2::uuid[])', [at.id, clientIds]) : [];
  const proto = b.proto && typeof b.proto === 'object' ? b.proto : null;
  // Agent ที่เชื่อมด้วย key จาก GHOLA: ดึงหน้าที่ บทเรียน และความรู้ล่าสุดจาก Lab ทุกครั้งที่ทำงาน
  if (Array.isArray(proto?.agents)) await Promise.all(proto.agents.slice(0, 12).map(async (a: any) => { const link = a?.qs; if (!link) return; const at = String(a.at || here).slice(0, 60); delete a.qs; delete a.at; const r = await brainFor(db, u.id, link, text, at); if ('brain' in r) a.brain = r.brain; else a.note = 'ใช้สมองจาก GHOLA ไม่ได้: ' + r.off; }));
  const context = proto ? { workspace: at.name, ...proto } : { workspace: at.name, agents: AGENTS.filter((a) => keys.includes(a.key)).map(({ key, name, role, duty }) => ({ key, name, role, duty })), clients: clients.map((c) => c.name) };
  const r: any = await think(db, process.env as any, { requestId: u.id + ':' + rid, accountId: u.id, workspaceId: at.id, action: action as Action, text, context, files });
  return r.ok ? json(r) : sorry(r.reason, u.trusted);
});

export const GET = (req: Request) => run(async () => {
  const g = await guard(req); if (g.res) return g.res;
  const id = new URL(req.url).searchParams.get('id') ?? ''; if (!/^[\w-]{8,64}$/.test(id)) return json({ error: 'bad_request' }, 400);
  const find = () => one('select status, reason, result, at from eco_ai_calls where id = $1 and account_id = $2', [g.user.id + ':' + id, g.user.id]);
  // งานค้างเกิน 10 นาที: ตรวจและปิดให้ก่อนตอบ ไม่ให้ผู้ใช้รอไม่จบหรือเสีย credits ฟรี
  let c = await find(); if (c?.status === 'open' && Date.now() - +new Date(c.at) > 600_000) { await closeStale(db, process.env as any, g.user.id); c = await find(); }
  return c ? json({ status: c.status, data: c.result, ...(c.status === 'refunded' ? { say: SAY[c.reason] ?? 'ทำไม่สำเร็จ' } : {}) }) : json({ error: 'not_found' }, 404);
});
