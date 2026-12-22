// เรียก Claude ให้ Quasar: จอง credits และงบ → นับ token → เรียก → เก็บต้นทุนจริง (ฟังก์ชัน eco_ai_* ชุดเดียวกับ brain.ts)
// ใช้ Sonnet ทุกแพ็กเกจ รวมเจ้าของ เพราะเทรน 1 ครั้งเรียกหลายสิบรอบ
import { usd, mask, type Db, type Env, type Reason } from '../brain.ts';
export const MODEL = 'claude-sonnet-5-5';
const SEARCH_USD = 0.01, MAX_SEARCH = 3; // $10 ต่อ 1,000 ครั้ง (platform.claude.com ตรวจ 22 ธ.ค. 2026)
export type Job = 'qs_write' | 'qs_chat' | 'qs_train' | 'qs_search';
export type Call = { id: string; accountId: string; workspaceId?: string; job: Job; system: string; user: string; schema?: unknown };
export type Out = { ok: true; data: any; urls: Set<string> } | { ok: false; reason: Reason };

export const S = (description = '') => ({ type: 'string', description });
export const L = (items: unknown, description = '') => ({ type: 'array', items, description });
export const O = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
export const N = (description = '') => ({ type: 'number', description });

const post = (env: Env, path: string, body: unknown, ms: number) => {
  if (!env.ANTHROPIC_API_KEY) throw new Error('ยังไม่ได้ตั้ง ANTHROPIC_API_KEY');
  return fetch((env.ANTHROPIC_BASE_URL ?? 'https://api.anthropic.com') + path, { method: 'POST', signal: AbortSignal.timeout(ms), headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2026-10-21', 'content-type': 'application/json' }, body: JSON.stringify(body) });
};
const BUSY = [429, 500, 502, 503, 529], nap = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function claude(db: Db, env: Env, q: Call): Promise<Out> {
  const act = (await db.query('select * from eco_ai_actions where id = $1', [q.job])).rows[0]; if (!act) return { ok: false, reason: 'unknown_action' };
  const search = q.job === 'qs_search', system = mask(q.system), user = mask(q.user);
  if (system.length + user.length > act.max_in * 5) return { ok: false, reason: 'too_long' };
  const hold = usd(MODEL, 0, act.max_out, act.max_in, 0) + (search ? SEARCH_USD * MAX_SEARCH : 0);
  const state = (await db.query('select eco_ai_begin($1,$2,$3,$4,$5,$6) as s', [q.id, q.accountId, q.workspaceId ?? null, q.job, MODEL, hold])).rows[0].s as string;
  if (state !== 'ok') return { ok: false, reason: state as Reason };
  const end = (ok: boolean, cost: number | null, i = 0, o = 0, why: string | null = null) => db.query('select eco_ai_end($1,$2,$3,$4,$5,$6)', [q.id, ok, cost, i, o, why]);
  const fail = async (reason: Reason, cost: number | null = 0, i = 0, o = 0): Promise<Out> => { await end(false, cost, i, o, reason); return { ok: false, reason }; };
  const ask: any = { model: MODEL, system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }], messages: [{ role: 'user', content: user }], output_config: { effort: 'low', ...(q.schema ? { format: { type: 'json_schema', schema: q.schema } } : {}) } };
  if (search) ask.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: MAX_SEARCH }];
  const until = Date.now() + (env.AI_BUDGET_MS ? Number(env.AI_BUDGET_MS) : 52_000), left = () => Math.max(1, until - Date.now());
  let sent = false;
  try {
    // ผลค้นเว็บนับล่วงหน้าไม่ได้ จึงนับเฉพาะงานที่ไม่ค้นเว็บ
    if (!search) {
      let c = await post(env, '/v1/messages/count_tokens', ask, 15_000);
      if (BUSY.includes(c.status)) { await nap(1200); c = await post(env, '/v1/messages/count_tokens', ask, 15_000); }
      if (!c.ok) { console.error('[quasar] count_tokens', c.status, (await c.text()).slice(0, 300)); return fail('claude'); }
      if ((await c.json()).input_tokens > act.max_in) return fail('too_long');
    }
    sent = true; const body = { ...ask, max_tokens: act.max_out };
    let r = await post(env, '/v1/messages', body, left());
    if (BUSY.includes(r.status) && left() > 20_000) { await nap(1500 + Math.random() * 1000); r = await post(env, '/v1/messages', body, left()); }
    if (!r.ok) { console.error('[quasar] messages', r.status, (await r.text()).slice(0, 300)); return fail('claude'); }
    const out: any = await r.json(), u = out.usage, w = u.cache_creation_input_tokens ?? 0, rc = u.cache_read_input_tokens ?? 0, i = u.input_tokens + w + rc, o = u.output_tokens;
    const cost = usd(MODEL, u.input_tokens, o, w, rc) + (u.server_tool_use?.web_search_requests ?? 0) * SEARCH_USD;
    if (out.stop_reason !== 'end_turn') return fail(out.stop_reason === 'max_tokens' ? 'cut' : out.stop_reason === 'pause_turn' ? 'timeout' : 'refused', cost, i, o);
    const found = out.content.map((b: any) => b.type === 'web_search_tool_result'), after = out.content.slice(found.lastIndexOf(true) + 1);
    const urls = new Set<string>(out.content.flatMap((b: any) => b.type === 'web_search_tool_result' && Array.isArray(b.content) ? b.content.map((x: any) => x.url) : []));
    const text = (search ? after : out.content).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
    let data: any = text.trim(); if (!data) return fail('bad_answer', cost, i, o);
    if (q.schema || search) try { data = JSON.parse(search ? text.slice(text.indexOf('['), text.lastIndexOf(']') + 1) : text); } catch { return fail('bad_answer', cost, i, o); }
    await end(true, cost, i, o); return { ok: true, data, urls };
  } catch (e: any) { console.error('[quasar] claude', e?.message); return fail('timeout', sent ? null : 0); }
}

export const HTTP: Record<string, number> = { off: 503, plan: 403, credits: 402, budget: 503, duplicate: 409, too_long: 413, no_account: 403, refused: 422, cut: 502, claude: 502, timeout: 504, bad_answer: 502 };
export const SAY: Record<string, string> = { off: 'เจ้าของปิด AI ของระบบไว้', plan: 'แพ็กเกจนี้ยังใช้ AI ใน Quasar ไม่ได้', credits: 'credits ไม่พอ', budget: 'งบ AI ของระบบเดือนนี้เต็มแล้ว', duplicate: 'ส่งคำขอนี้ไปแล้ว', too_long: 'ข้อความหรือข้อมูลยาวเกินไป', refused: 'Claude ไม่ตอบเรื่องนี้ ลองปรับข้อความ', cut: 'คำตอบยาวเกินไป ลองแบ่งงานให้เล็กลง', claude: 'เชื่อมต่อ Claude ไม่สำเร็จ ลองใหม่อีกครั้ง', timeout: 'Claude ตอบช้าเกินไป ลองใหม่อีกครั้ง', bad_answer: 'คำตอบอ่านไม่ได้ กดลองใหม่' };
