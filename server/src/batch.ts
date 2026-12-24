// งานใหญ่ของออฟฟิศ (รันทั้งห้อง) ส่งผ่าน Message Batches API: ช้ากว่า (ส่วนใหญ่ไม่กี่นาที ช้าสุด 24 ชม.) แต่ราคาลด 50%
// จอง credits ตอนส่ง · คิดเงินจริงตอนรับผล · ล้มเหลว หมดอายุ หรือยกเลิก คืน credits ทั้งหมด
// กติกา: ห้ามปิดงานหรือคืน credits โดยเดา ถ้าไม่รู้ว่าคำขอไปถึงไหม ต้องถาม Claude ก่อน
import { planOf } from './owner.ts';
import { createHash } from 'node:crypto';
import { api, mask, pickModel, effortOf, usd, RULES, JOB, SHAPE, type Db, type Env, type Reason } from './brain.ts';
const HALF = 0.5, MIN = 60_000;
export const STALE = 10 * MIN;
export type Run = { requestId: string; accountId: string; workspaceId?: string; text: string; context: unknown; deep?: boolean; files?: { name: string; text: string }[] };
export type State = { state: 'run' | 'done' | 'failed' | 'cancelled'; since?: string; stopping?: boolean; data?: any; reason?: string };
export const cid = (id: string) => createHash('sha256').update(id).digest('hex').slice(0, 40);

export async function submitRun(db: Db, env: Env, q: Run): Promise<{ ok: true } | { ok: false; reason: Reason }> {
  const text = mask(q.text.trim()); if (!text) return { ok: false, reason: 'empty' };
  const context = mask(JSON.stringify(q.context ?? {})).replace(/</g, '\\u003c');
  const files = (q.files ?? []).map((f, i) => ({ type: 'text', text: 'REF ' + (i + 1) + ': ' + mask(f.name) + '\n<ref>' + mask(f.text).replace(/</g, '‹') + '</ref>' }));
  const row = q.deep ? 'run_pro' : 'run', act = (await db.query('select * from eco_ai_actions where id = $1', [row])).rows[0]; if (!act) return { ok: false, reason: 'unknown_action' };
  if (text.length + context.length + files.reduce((n, f) => n + f.text.length, 0) > act.max_in * 5) return { ok: false, reason: 'too_long' };
  const plan = await planOf(db, q.accountId, env.OWNER_EMAIL); if (!plan) return { ok: false, reason: 'no_account' };
  const model = pickModel(row, plan);
  const state = (await db.query('select eco_ai_begin_quark($1,$2,$3,$4,$5,$6,$7) as s', [q.requestId, q.accountId, q.workspaceId ?? null, row, model, usd(model, 0, act.max_out, act.max_in, 0) * HALF, plan === 'owner'])).rows[0].s as Reason | 'ok';
  if (state !== 'ok') return { ok: false, reason: state };
  const end = async (reason: Reason) => { await shut(db, q.requestId, 'failed', 0, 0, 0, reason); return { ok: false as const, reason }; };
  // กฎและงานอยู่หน้าสุดติด cache ร่วมกันทุกห้องที่ส่งพร้อมกัน
  const ask = { model, system: [{ type: 'text', text: RULES }, { type: 'text', text: 'งานนี้: ' + JOB.run, cache_control: { type: 'ephemeral' } }], messages: [{ role: 'user', content: [{ type: 'text', text: `<context>${context}</context>` }, ...files, { type: 'text', text }] }], output_config: { effort: effortOf('run'), format: { type: 'json_schema', schema: SHAPE.run } } };
  // นับ token จริงก่อน เพื่อให้ต้นทุนไม่เกินที่จองไว้
  try { const n = await api(env, '/v1/messages/count_tokens', { body: ask, ms: 15_000 }); if (!n.ok) return end('claude'); if ((await n.json()).input_tokens > act.max_in) return end('too_long'); } catch { return end('claude'); }
  await db.query('insert into eco_ai_batches (request_id, account_id) values ($1,$2)', [q.requestId, q.accountId]);
  let r: Response; try { r = await api(env, '/v1/messages/batches', { body: { requests: [{ custom_id: cid(q.requestId), params: { ...ask, max_tokens: act.max_out } }] }, ms: 30_000 }); }
  catch { return { ok: true }; }   // ไม่รู้ว่าถึงไหม: ถือว่ายังรอ แล้ว collect จะไปถาม Claude เอง
  if (!r.ok) return r.status >= 500 ? { ok: true } : end('claude');
  const id = (await r.json().catch(() => ({}))).id; if (id) await db.query('update eco_ai_batches set batch_id = $2 where request_id = $1', [q.requestId, id]);
  return { ok: true };
}

const shut = async (db: Db, id: string, status: 'done' | 'failed' | 'cancelled', cost: number | null, i = 0, o = 0, why: string | null = null, data?: unknown) => {
  // ผลต้องอยู่ใน DB ก่อนสถานะเป็น done เสมอ ใครมาถามระหว่างนี้จะไม่เจองานเสร็จที่ไม่มีผล
  if (data) await db.query("update eco_ai_calls set result = $2 where id = $1 and status = 'open'", [id, JSON.stringify(data)]);
  await db.query('select eco_ai_end($1,$2,$3,$4,$5,$6)', [id, status === 'done', cost, i, o, why]);
  await db.query("update eco_ai_batches set status = $2, done_at = now() where request_id = $1 and status = 'open'", [id, status]);
};

// ผลของคำขอนี้ในคิวหนึ่ง: undefined = อ่านผลไม่ได้ตอนนี้ · null = ไม่มีคำขอนี้ในคิว
async function lineOf(env: Env, batch: any, id: string) {
  if (!batch.results_url) return null; const r = await api(env, '/v1/messages/batches/' + batch.id + '/results', { ms: 30_000 }); if (!r.ok) return undefined;
  return (await r.text()).split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).find((x) => x?.custom_id === cid(id)) ?? null;
}
// ส่งไปแล้วไม่รู้ผล: ไล่ดูคิวที่สร้างช่วงเดียวกันที่ Claude · 'none' = ยืนยันแล้วว่าไม่ถึง · 'wait' = ยังตอบไม่ได้
async function findBatch(env: Env, id: string, at: number): Promise<any | 'none' | 'wait'> {
  let after = ''; let wait = false;
  for (let page = 0; page < 10; page++) {
    const r = await api(env, '/v1/messages/batches?limit=100' + (after ? '&after_id=' + after : ''), { ms: 15_000 }); if (!r.ok) return 'wait';
    const l = await r.json(), all: any[] = l.data ?? [];
    for (const b of all) { const t = +new Date(b.created_at); if (t < at - MIN || t > at + 5 * MIN) continue; if (b.processing_status !== 'ended') { wait = true; continue; } const x = await lineOf(env, b, id); if (x) return b; if (x === undefined) wait = true; }
    if (!l.has_more || !all.length || +new Date(all[all.length - 1].created_at) < at - MIN) return wait ? 'wait' : 'none';
    after = l.last_id ?? all[all.length - 1].id;
  }
  return 'wait';
}

// เช็กคิว: ยังไม่เสร็จ → run · เสร็จ → เก็บผลและคิดเงินจริง (ครึ่งราคา) · ล้มเหลวหรือยกเลิก → คืน credits · ไม่ใช่ของบัญชีนี้ → null
export async function collect(db: Db, env: Env, requestId: string, accountId: string): Promise<State | null> {
  const c = (await db.query("select c.status, c.model, c.reason, c.result, c.at, b.batch_id, b.status as queue, b.cancel_at from eco_ai_calls c left join eco_ai_batches b on b.request_id = c.id where c.id = $1 and c.account_id = $2 and c.action in ('run', 'run_pro')", [requestId, accountId])).rows[0]; if (!c) return null;
  if (c.status === 'done') return c.result ? { state: 'done', data: c.result } : { state: 'failed', reason: 'expired' };
  if (c.status === 'refunded') return { state: c.queue === 'cancelled' || c.reason === 'cancelled' ? 'cancelled' : 'failed', reason: c.reason };
  const at = +new Date(c.at), wait: State = { state: 'run', since: new Date(at).toISOString(), ...(c.cancel_at ? { stopping: true } : {}) }, fail = async (why: string, cost: number | null = 0, i = 0, o = 0): Promise<State> => { await shut(db, requestId, 'failed', cost, i, o, why); return { state: 'failed', reason: why }; };
  if (!c.queue) return Date.now() - at > STALE ? fail('claude') : wait;   // หยุดก่อนถึงขั้นส่งเข้าคิว
  try {
    let id = c.batch_id;
    if (!id) { if (Date.now() - at < STALE) return wait; const f = await findBatch(env, requestId, at); if (f === 'wait') return wait; if (f === 'none') return fail('claude'); id = f.id; await db.query('update eco_ai_batches set batch_id = $2 where request_id = $1', [requestId, id]); }
    const r = await api(env, '/v1/messages/batches/' + id, { ms: 15_000 }); if (r.status === 404) return fail('claude', null); if (!r.ok) return wait;
    const info = await r.json(); if (info.processing_status !== 'ended') { if (c.cancel_at && info.processing_status === 'in_progress') await api(env, '/v1/messages/batches/' + id + '/cancel', { body: {}, ms: 15_000 }).catch(() => null); return wait; }
    const line = await lineOf(env, info, requestId); if (line === undefined) return wait;
    if (line?.result?.type === 'canceled') { await shut(db, requestId, 'cancelled', 0, 0, 0, 'cancelled'); return { state: 'cancelled', reason: 'cancelled' }; }
    if (line?.result?.type !== 'succeeded') return fail(line?.result?.type === 'expired' ? 'timeout' : 'claude');
    const m = line.result.message, u = m.usage, w = u.cache_creation_input_tokens ?? 0, rc = u.cache_read_input_tokens ?? 0, i = u.input_tokens + w + rc, o = u.output_tokens, cost = usd(c.model, u.input_tokens, o, w, rc) * HALF;
    if (m.stop_reason !== 'end_turn') return fail(m.stop_reason === 'max_tokens' ? 'cut' : 'refused', cost, i, o);
    let data; try { data = JSON.parse(m.content.filter((x: any) => x.type === 'text').map((x: any) => x.text).join('')); } catch { return fail('bad_answer', cost, i, o); }
    if (!Array.isArray(data?.files) || !data.files.length) return fail('bad_answer', cost, i, o);
    await shut(db, requestId, 'done', cost, i, o, null, data); return { state: 'done', data };
  } catch { return wait; }   // ต่อ Claude ไม่ได้ชั่วคราว: ยังไม่รู้ผล จึงยังไม่ปิดงาน
}

// ยกเลิกงานในคิว: แจ้ง Claude แล้วรอคำยืนยัน · ถ้า Claude ทำเสร็จก่อน งานนั้นยังได้ผลตามปกติ
export async function cancelRun(db: Db, env: Env, requestId: string, accountId: string): Promise<State | null> {
  await db.query("update eco_ai_batches set cancel_at = coalesce(cancel_at, now()) where request_id = $1 and account_id = $2 and status = 'open'", [requestId, accountId]);
  return collect(db, env, requestId, accountId);
}

// งานที่ค้างเกิน 10 นาที (server หยุดกลางทาง): งานในคิวถาม Claude ก่อนปิด · งานตอบทันทีเกินเวลาของ server ไปแล้ว (60 วิ) จึงคืน credits แต่คงงบที่จองไว้ เพราะ Claude อาจคิดเงินแล้ว
export async function closeStale(db: Db, env: Env, accountId: string): Promise<number> {
  const rows = (await db.query("select id, action from eco_ai_calls where account_id = $1 and status = 'open' and at < now() - interval '10 minutes' order by at limit 5", [accountId])).rows;
  for (const c of rows) if (['run', 'run_pro'].includes(c.action)) await collect(db, env, c.id, accountId); else await db.query('select eco_ai_end($1,false,null,0,0,$2)', [c.id, 'timeout']);
  return rows.length;
}
