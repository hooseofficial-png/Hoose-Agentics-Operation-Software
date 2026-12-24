// ปัญหาจริงของ Workspace: การเชื่อมต่อที่ล้ม งาน AI ที่ไม่สำเร็จ งบ AI ใกล้เต็ม และการล็อกยาม · ไม่มีข้อมูลตัวอย่าง
import { spaceOf, type Q } from './space.ts';
export type Problem = { id: string; level: 'high' | 'mid' | 'low'; source: string; text: string; at: string | null; page: string };
const WHY: Record<string, string> = { claude: 'ต่อ Claude ไม่ได้', timeout: 'Claude ตอบช้าเกินไป', refused: 'Claude ไม่ตอบคำขอนี้', cut: 'คำตอบยาวเกิน', bad_answer: 'คำตอบผิดรูปแบบ', too_long: 'ข้อมูลหรือไฟล์ยาวเกิน' };
export const ACT: Record<string, string> = { ask: 'ตอบคำถาม', act: 'วางขั้นตอน', think: 'คิดตาม Process', agent: 'สร้าง Agent', deliver: 'ทำผลงาน', deliver_ref: 'ทำผลงานจากไฟล์', fix: 'แก้ผลงาน', pool: 'ผสม Pool', team: 'ประชุมทีม', train: 'เทรน Agent', client_sum: 'สรุปลูกค้า', brief: 'วางโครงห้อง', run_pro: 'รันห้องแบบคิดลึก', run: 'รันงานของห้อง', meet: 'ประชุมทุกฝ่าย', qs_chat: 'GHOLA คุย', qs_train: 'GHOLA เทรน', qs_search: 'GHOLA ค้นเว็บ', qs_write: 'GHOLA เขียน' };
export async function problems(db: Q, u: { id: string; plan: string }, ws: unknown): Promise<Problem[]> {
  const s = await spaceOf(db, u.id, ws), out: Problem[] = [];
  // กล่องเมลเป็นของส่วนตัว: เห็นเฉพาะคนที่เชื่อม · ชื่อการเชื่อมอื่นอาจมีอีเมลของเจ้าของ สมาชิกจึงเห็นแค่ชื่อระบบ
  for (const x of (await db.query("select id, app, kind, name, status, last_error, coalesce(last_at, created_at) as at from eco_sources where ((app <> 'gmail' and account_id = $1 and workspace_id = $2) or (app = 'gmail' and account_id = $3 and workspace_id = $4)) and (status = 'error' or (kind = 'webhook' and last_at is null and created_at < now() - interval '1 day')) order by at desc limit 50", [s.owner, s.space, u.id, ws])).rows.map((r) => s.mine || r.kind !== 'oauth' || r.app === 'gmail' ? r : { ...r, name: r.name.split(' · ')[0] }))
    out.push(x.status === 'error' ? { id: 's:' + x.id, level: 'high', source: x.name, text: x.last_error || 'ดึงข้อมูลไม่ได้', at: x.at, page: 'Connect' } : { id: 's:' + x.id, level: 'low', source: x.name, text: 'สร้าง Webhook แล้ว แต่ยังไม่มีข้อมูลเข้ามาเลย', at: x.at, page: 'Connect' });
  // งาน AI ของ Workspace นี้ (และงานเก่าที่ไม่ระบุพื้นที่) รวมสาเหตุเดียวกันเป็นเรื่องเดียว
  for (const x of (await db.query("select action, reason, count(*)::int n, max(at) as at from eco_ai_calls where account_id = $1 and (workspace_id = $2 or workspace_id is null) and status = 'refunded' and reason is distinct from 'cancelled' and at > now() - interval '7 days' group by 1, 2 order by at desc limit 20", [u.id, s.id])).rows)
    out.push({ id: 'a:' + x.action + ':' + x.reason, level: ['claude', 'timeout'].includes(x.reason) ? 'mid' : 'low', source: 'Claude', text: (ACT[x.action] ?? x.action) + ' ไม่สำเร็จ ' + x.n + ' ครั้งใน 7 วัน · ' + (WHY[x.reason] ?? 'ไม่ทราบสาเหตุ') + ' · คืน credits แล้ว', at: x.at, page: ['brief', 'run', 'meet'].includes(x.action) ? 'Office' : 'Library' });
  if (u.plan === 'owner') {
    const b = (await db.query("select s.enabled, s.month_cap_usd::float cap, (select coalesce(sum(coalesce(cost_usd, held_usd)), 0) from eco_ai_calls where at >= date_trunc('month', now()))::float used from eco_ai_settings s")).rows[0];
    if (b && !b.enabled) out.push({ id: 'ai:off', level: 'high', source: 'Claude', text: 'AI ปิดอยู่ทั้งระบบ', at: null, page: 'Connect' });
    else if (b && b.used >= b.cap * 0.8) out.push({ id: 'ai:cap', level: b.used >= b.cap ? 'high' : 'mid', source: 'งบ AI', text: 'ใช้ไป $' + b.used.toFixed(2) + ' จาก $' + b.cap + ' ของเดือนนี้', at: null, page: 'Connect' });
  } else {
    const c = (await db.query("select a.credits_left n, p.credits t, a.plan = 'free' and not exists (select 1 from eco_free_grants f where f.account_id = a.id) as fresh from eco_accounts a join eco_plans p on p.id = a.plan where a.id = $1", [u.id])).rows[0];
    if (c?.fresh && !c.n) out.push({ id: 'verify', level: 'mid', source: 'บัญชี', text: 'ยืนยันอีเมลเพื่อรับ 100 credits ฟรี', at: null, page: 'Account' });
    else if (c && c.n <= c.t * 0.1) out.push({ id: 'credits', level: c.n ? 'mid' : 'high', source: 'credits', text: c.n ? 'credits เหลือ ' + c.n : 'credits หมดแล้ว', at: null, page: 'Account' });
  }
  const g = (await db.query('select fails, locked_until, updated_at from eco_guard_pins where owner_id = $1 and space_id = $2 and (locked_until > now() or fails >= 3)', [s.owner, s.space])).rows[0];
  if (g) out.push({ id: 'guard', level: 'high', source: 'Security guard', text: 'มีคนใส่ Passcode ผิด ' + g.fails + ' ครั้งติดกัน', at: g.updated_at, page: 'Account' });
  const rank = { high: 0, mid: 1, low: 2 }; return out.sort((a, b) => rank[a.level] - rank[b.level] || +new Date(b.at ?? 0) - +new Date(a.at ?? 0));
}
