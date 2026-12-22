export const maxDuration = 60;
// สั่ง AI จริง: ตรวจผู้ใช้ → สร้างบริบทจาก Pool ฝั่ง server → brain หัก credits และเรียก Claude
import { json, guard, body } from '@/lib/http';
import { db, all, one } from '@/lib/db';
import { think, type Action } from '@/server/src/brain';
import { AGENTS, ACTIONS } from '@/lib/agents';
import { brainFor } from '@/server/src/quasar/api';

const HTTP: Record<string, number> = { off: 503, plan: 403, credits: 402, budget: 503, duplicate: 409, too_long: 413, empty: 400, bad_file: 400, unknown_action: 400, no_account: 403, refused: 422, cut: 422, claude: 502, timeout: 504, bad_answer: 502 };
const SAY: Record<string, string> = { off: 'เจ้าของยังไม่ได้เปิด AI', plan: 'แพ็กเกจนี้ยังใช้คำสั่งนี้ไม่ได้ อัปเกรดเป็น Plus เพื่อสร้างของใหม่', credits: 'credits ไม่พอ', budget: 'งบ AI ของระบบเดือนนี้เต็มแล้ว', duplicate: 'ส่งคำขอนี้ไปแล้ว', too_long: 'ข้อความยาวเกินไป', empty: 'พิมพ์คำสั่งก่อน', refused: 'Claude ไม่ตอบคำขอนี้ credits คืนแล้ว', cut: 'คำตอบยาวเกิน ลองแบ่งงานให้เล็กลง credits คืนแล้ว', claude: 'ต่อ Claude ไม่ได้ credits คืนแล้ว', timeout: 'Claude ตอบช้าเกินไป credits คืนแล้ว', bad_answer: 'คำตอบผิดรูปแบบ credits คืนแล้ว' };

export async function POST(req: Request) {
  const g = await guard(req, true); if (g.res) return g.res; const u = g.user;
  const b = await body(req), action = String(b.action ?? ''), text = String(b.text ?? '').slice(0, 8000), rid = String(b.requestId ?? '');
  if (!(ACTIONS.some((a) => a.id === action) || action === 'fix') || !/^[\w-]{8,64}$/.test(rid)) return json({ error: 'bad_request' }, 400);
  const keys: string[] = Array.isArray(b.pool) ? b.pool.filter((k: unknown) => typeof k === 'string').slice(0, 12) : [];
  const clientIds: string[] = Array.isArray(b.clients) ? b.clients.filter((k: unknown) => typeof k === 'string').slice(0, 5) : [];
  const ws = await one('select id, name from eco_workspaces where id = $1', [u.workspace]);
  const clients = clientIds.length ? await all('select name from eco_clients where workspace_id = $1 and id = any($2::uuid[])', [u.workspace, clientIds]) : [];
  const proto = b.proto && typeof b.proto === 'object' ? b.proto : null;
  // Agent ที่เชื่อมด้วย key จาก Quasar: ดึงหน้าที่ บทเรียน และความรู้ล่าสุดจาก Lab ทุกครั้งที่ทำงาน
  if (Array.isArray(proto?.agents)) await Promise.all(proto.agents.slice(0, 12).map(async (a: any) => { const link = a?.qs; if (!link) return; const at = String(a.at || ws?.name || '').slice(0, 60); delete a.qs; delete a.at; const r = await brainFor(db, u.id, link, text, at); if ('brain' in r) a.brain = r.brain; else a.note = 'ใช้สมองจาก Quasar ไม่ได้: ' + r.off; }));
  const context = proto ? { workspace: ws?.name, ...proto } : { workspace: ws?.name, agents: AGENTS.filter((a) => keys.includes(a.key)).map(({ key, name, role, duty }) => ({ key, name, role, duty })), clients: clients.map((c) => c.name) };
  const r: any = await think(db, process.env as any, { requestId: u.id + ':' + rid, accountId: u.id, workspaceId: u.workspace, action: action as Action, text, context });
  // ประชุมทีมใช้เวลานาน เก็บคำตอบไว้ให้หน้าเว็บมารับต่อผ่าน GET ได้
  if (r.ok && action === 'team') await db.query('update eco_ai_calls set result = $2 where id = $1', [u.id + ':' + rid, JSON.stringify(r.data)]).catch((e) => console.error('[ai] เก็บคำตอบไม่ได้', e.message));
  return r.ok ? json(r) : json({ error: r.reason, say: SAY[r.reason] ?? 'ทำไม่สำเร็จ' }, HTTP[r.reason] ?? 502);
}

export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res;
  const id = new URL(req.url).searchParams.get('id') ?? ''; if (!/^[\w-]{8,64}$/.test(id)) return json({ error: 'bad_request' }, 400);
  const c = await one('select status, reason, result from eco_ai_calls where id = $1 and account_id = $2', [g.user.id + ':' + id, g.user.id]);
  return c ? json({ status: c.status, data: c.result, ...(c.status === 'refunded' ? { say: SAY[c.reason] ?? 'ทำไม่สำเร็จ' } : {}) }) : json({ error: 'not_found' }, 404);
}
