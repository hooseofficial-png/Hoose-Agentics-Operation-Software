export const maxDuration = 60;
// สั่ง AI จริง: ตรวจผู้ใช้ → สร้างบริบทจาก Pool ฝั่ง server → brain หัก credits และเรียก Claude
import { json, guard, body, run } from '@/lib/http';
import { db, all, one } from '@/lib/db';
import { think, type Action } from '@/server/src/brain';
import { AGENTS, ACTIONS } from '@/lib/agents';
import { forAi } from '@/server/src/files';
import { runAgent } from '@/server/src/agentlink';
import { agentApi } from '@/lib/agentapi';
// งานที่หน้าแอปสั่งได้เพิ่มจากรายการคำสั่ง: แก้ผลงาน และงานที่อ่านไฟล์จริง
const MORE = ['fix', 'refine', 'deliver_ref', 'train', 'client_sum'], READS = ['deliver_ref', 'train', 'client_sum'];

const HTTP: Record<string, number> = { off: 503, plan: 403, credits: 402, budget: 503, duplicate: 409, too_long: 413, empty: 400, bad_file: 400, unknown_action: 400, no_account: 403, refused: 422, cut: 422, claude: 502, timeout: 504, bad_answer: 502 };
const SAY: Record<string, string> = { off: 'เจ้าของยังไม่ได้เปิด AI', plan: 'แพ็กเกจนี้ยังใช้คำสั่งนี้ไม่ได้ อัปเกรดเป็น Plus เพื่อสร้างของใหม่', credits: 'credits ไม่พอ', budget: 'งบ AI ของระบบเดือนนี้เต็มแล้ว', duplicate: 'ส่งคำขอนี้ไปแล้ว', too_long: 'ข้อมูลหรือไฟล์ยาวเกินที่งานนี้อ่านได้ ลองแบ่งไฟล์ให้สั้นลง', bad_file: 'อ่านไฟล์นี้ไม่ได้', empty: 'พิมพ์คำสั่งก่อน', refused: 'Claude ไม่ตอบคำขอนี้ credits คืนแล้ว', cut: 'คำตอบยาวเกิน ลองแบ่งงานให้เล็กลง credits คืนแล้ว', claude: 'ต่อ Claude ไม่ได้ credits คืนแล้ว', timeout: 'Claude ตอบช้าเกินไป credits คืนแล้ว', bad_answer: 'คำตอบผิดรูปแบบ credits คืนแล้ว' };

export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const u = g.user;
  const b = await body(req), action = String(b.action ?? ''), text = String(b.text ?? '').slice(0, 8000), rid = String(b.requestId ?? '');
  if (!(ACTIONS.some((a) => a.id === action) || MORE.includes(action)) || !/^[\w-]{8,64}$/.test(rid)) return json({ error: 'bad_request' }, 400);
  const files = READS.includes(action) ? await forAi(db, u.id, b.files) : [];
  if (READS.includes(action) && !files.length) return json({ error: 'files', say: 'ยังไม่มีข้อมูลให้ Claude อ่าน' }, 400);
  const keys: string[] = Array.isArray(b.pool) ? b.pool.filter((k: unknown) => typeof k === 'string').slice(0, 12) : [];
  const clientIds: string[] = Array.isArray(b.clients) ? b.clients.filter((k: unknown) => typeof k === 'string').slice(0, 5) : [];
  const ws = await one('select id, name from eco_workspaces where id = $1', [u.workspace]);
  const clients = clientIds.length ? await all('select name from eco_clients where workspace_id = $1 and id = any($2::uuid[])', [u.workspace, clientIds]) : [];
  const proto = b.proto && typeof b.proto === 'object' ? b.proto : null;
  // Agent ภายนอกที่เชื่อมด้วย API key: เรียกให้ทำงานจริงผ่าน API ก่อน แล้วใช้เฉพาะผลลัพธ์ · คำขอซ้ำหรือ credits หมดต้องไม่ไปเรียกให้ปลายทางคิดเงิน
  const t0 = Date.now(), ext = Array.isArray(proto?.agents) ? proto.agents.slice(0, 12).filter((a: any) => a?.qs) : [];
  if (ext.length) {
    if (await one('select 1 from eco_ai_calls where id = $1', [u.id + ':' + rid])) return json({ error: 'duplicate', say: SAY.duplicate }, HTTP.duplicate);
    if (u.plan !== 'owner' && u.credits_left <= 0) return json({ error: 'credits', say: SAY.credits }, HTTP.credits);
    if (!(await one('select enabled from eco_ai_settings'))?.enabled) return json({ error: 'off', say: SAY.off }, HTTP.off);
    await Promise.all(ext.map(async (a: any, i: number) => { const id = a.qs, at = String(a.at || ws?.name || '').slice(0, 60); delete a.qs; delete a.at; if (i >= 3) { a.note = 'ยังไม่ได้เรียก Agent นี้ เรียกได้ครั้งละ 3 ตัว'; return; } const r = await runAgent(db, u.id, agentApi(req), id, text, at); if ('result' in r) { a.result = r.result; a.note = 'result คือผลงานจริงจาก Agent ตัวนี้ ใช้เป็นข้อมูลหลัก'; } else a.note = 'เรียก Agent นี้ไม่ได้: ' + r.off; }));
  }
  const context = proto ? { workspace: ws?.name, ...proto } : { workspace: ws?.name, agents: AGENTS.filter((a) => keys.includes(a.key)).map(({ key, name, role, duty }) => ({ key, name, role, duty })), clients: clients.map((c) => c.name) };
  const r: any = await think(db, (ext.length ? { ...process.env, AI_BUDGET_MS: String(Math.max(20_000, 54_000 - (Date.now() - t0))) } : process.env) as any, { requestId: u.id + ':' + rid, accountId: u.id, workspaceId: u.workspace, action: action as Action, text, context, files });
  return r.ok ? json(r) : json({ error: r.reason, say: r.reason === 'credits' && !u.trusted ? 'ยืนยันอีเมลก่อน เพื่อรับ 100 credits ฟรี' : SAY[r.reason] ?? 'ทำไม่สำเร็จ' }, HTTP[r.reason] ?? 502);
});

export const GET = (req: Request) => run(async () => {
  const g = await guard(req); if (g.res) return g.res;
  const id = new URL(req.url).searchParams.get('id') ?? ''; if (!/^[\w-]{8,64}$/.test(id)) return json({ error: 'bad_request' }, 400);
  const c = await one('select status, reason, result from eco_ai_calls where id = $1 and account_id = $2', [g.user.id + ':' + id, g.user.id]);
  return c ? json({ status: c.status, data: c.result, ...(c.status === 'refunded' ? { say: SAY[c.reason] ?? 'ทำไม่สำเร็จ' } : {}) }) : json({ error: 'not_found' }, 404);
});
