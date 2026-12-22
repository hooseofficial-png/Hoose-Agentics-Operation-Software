// งานใหญ่ของออฟฟิศ (รันทั้งห้อง) ส่งผ่าน Message Batches API: ช้ากว่า (ส่วนใหญ่ไม่กี่นาที ช้าสุด 24 ชม.) แต่ราคาลด 50%
// จอง credits ตอนส่ง · คิดเงินจริงตอนรับผล · ถ้าคิวล้มเหลวหรือหมดอายุ คืน credits ทั้งหมด
import { createHash } from 'node:crypto';
import { api, mask, pickModel, effortOf, usd, RULES, JOB, SHAPE, type Db, type Env } from './brain';
const HALF = 0.5;
export type Run = { requestId: string; accountId: string; workspaceId?: string; text: string; context: unknown; files?: { name: string; text: string }[] };
const cid = (id: string) => createHash('sha256').update(id).digest('hex').slice(0, 40);
export async function submitRun(db: Db, env: Env, q: Run): Promise<{ ok: true } | { ok: false; reason: string }> {
  const text = mask(q.text.trim()); if (!text) return { ok: false, reason: 'empty' };
  const context = mask(JSON.stringify(q.context ?? {})).replace(/</g, '\\u003c');
  const files = (q.files ?? []).slice(0, 5).map((f, i) => ({ type: 'text', text: 'REF ' + (i + 1) + ': ' + mask(f.name) + '\n' + mask(String(f.text ?? '').slice(0, 20000)) }));
  const act = (await db.query("select * from eco_ai_actions where id = 'run'")).rows[0]; if (!act) return { ok: false, reason: 'unknown_action' };
  if (text.length + context.length + files.reduce((n, f) => n + f.text.length, 0) > act.max_in * 4) return { ok: false, reason: 'too_long' };
  const plan = (await db.query('select plan from eco_accounts where id = $1', [q.accountId])).rows[0]?.plan; if (!plan) return { ok: false, reason: 'no_account' };
  const model = pickModel('run', plan);
  const state = (await db.query('select eco_ai_begin($1,$2,$3,$4,$5,$6) as s', [q.requestId, q.accountId, q.workspaceId ?? null, 'run', model, usd(model, 0, act.max_out, act.max_in, 0) * HALF])).rows[0].s as string;
  if (state !== 'ok') return { ok: false, reason: state };
  // กฎและงานอยู่หน้าสุดติด cache ร่วมกันทุกห้องที่ส่งพร้อมกัน
  const params = { model, max_tokens: act.max_out, system: [{ type: 'text', text: RULES }, { type: 'text', text: 'งานนี้: ' + JOB.run, cache_control: { type: 'ephemeral' } }], messages: [{ role: 'user', content: [{ type: 'text', text: `<context>${context}</context>` }, ...files, { type: 'text', text }] }], output_config: { effort: effortOf('run'), format: { type: 'json_schema', schema: SHAPE.run } } };
  try {
    const r = await api(env, '/v1/messages/batches', { body: { requests: [{ custom_id: cid(q.requestId), params }] }, ms: 30_000 });
    if (!r.ok) throw new Error('batch ' + r.status);
    const b = await r.json();
    await db.query('insert into eco_ai_batches (request_id, account_id, batch_id) values ($1,$2,$3)', [q.requestId, q.accountId, b.id]);
    return { ok: true };
  } catch (e) { await db.query('select eco_ai_end($1,false,0,0,0,$2)', [q.requestId, 'claude']); return { ok: false, reason: 'claude' }; }
}
// เช็กคิว: ยังไม่เสร็จ → run · เสร็จ → เก็บผลและคิดเงินจริง (ครึ่งราคา) · ล้มเหลว → คืน credits
export async function collect(db: Db, env: Env, requestId: string, accountId: string): Promise<{ state: 'run' | 'done' | 'failed'; data?: any }> {
  const b = (await db.query('select * from eco_ai_batches where request_id = $1 and account_id = $2', [requestId, accountId])).rows[0]; if (!b) return { state: 'failed' };
  if (b.status !== 'open') { const c = (await db.query('select result from eco_ai_calls where id = $1', [requestId])).rows[0]; return b.status === 'done' ? { state: 'done', data: c?.result } : { state: 'failed' }; }
  const r = await api(env, '/v1/messages/batches/' + b.batch_id, { ms: 15_000 }); if (!r.ok) return { state: 'run' };
  const info = await r.json(); if (info.processing_status !== 'ended') return { state: 'run' };
  const close = async (ok: boolean, cost: number, i = 0, o = 0, why: string | null = null, data?: unknown) => { await db.query('select eco_ai_end($1,$2,$3,$4,$5,$6)', [requestId, ok, cost, i, o, why]); if (data) await db.query('update eco_ai_calls set result = $2 where id = $1', [requestId, JSON.stringify(data)]); await db.query('update eco_ai_batches set status = $2, done_at = now() where request_id = $1', [requestId, ok ? 'done' : 'failed']); };
  const res = await api(env, new URL(info.results_url).pathname, { ms: 30_000 }); if (!res.ok) return { state: 'run' };
  const line = (await res.text()).split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).find((x) => x?.custom_id === cid(requestId));
  if (line?.result?.type !== 'succeeded') { await close(false, 0, 0, 0, 'claude'); return { state: 'failed' }; }
  const m = line.result.message, u = m.usage, w = u.cache_creation_input_tokens ?? 0, rc = u.cache_read_input_tokens ?? 0, cost = usd(m.model, u.input_tokens, u.output_tokens, w, rc) * HALF;
  let data; try { data = JSON.parse(m.content.filter((x: any) => x.type === 'text').map((x: any) => x.text).join('')); } catch { await close(false, cost, u.input_tokens + w + rc, u.output_tokens, 'bad_answer'); return { state: 'failed' }; }
  await close(true, cost, u.input_tokens + w + rc, u.output_tokens, null, data); return { state: 'done', data };
}
