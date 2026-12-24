// ออฟฟิศ: ตรวจข้อมูลที่หน้าจอส่งมา ผูกกับ Workspace จริง แล้วส่งให้ Claude · ไม่มีคำตอบจากกฎ
import { think, type Answer, type Db, type Env, type Reason } from './brain.ts';
import { submitRun, collect, cancelRun, closeStale, STALE, type State } from './batch.ts';
import { askAgent } from './agentkeys.ts';
import { spaceOf, editOf, canEdit, Err, type Space } from './space.ts';
type Obj = Record<string, any>;
const str = (v: unknown, n: number) => typeof v === 'string' ? v.slice(0, n) : '', list = (v: unknown, n: number): any[] => Array.isArray(v) ? v.slice(0, n) : [], obj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const bad = (say: string) => new Err(400, 'bad_request', say);
const rid = (v: unknown) => { if (typeof v !== 'string' || !/^[\w-]{8,64}$/.test(v)) throw bad('คำขอไม่ถูกต้อง โหลดหน้าใหม่แล้วลองอีกครั้ง'); return v; };
// งานเป็นของห้องใน Workspace: ใครกดก่อนได้ทำและเป็นคนจ่าย credits · คนที่กดตามได้งานเดิม ไม่สร้างใหม่ (015)
export type Job = { id: string; by: string; at: string; joined: boolean };
type Kind = 'brief' | 'run' | 'meet';
async function take(db: Db, at: Space, kind: Kind, key: string, me: string): Promise<Job & { request: string }> {
  const r = (await db.query('select * from eco_office_take($1,$2,$3,$4,$5,$6)', [at.id, key, key.replace(/-\d+$/, ''), kind, me + ':' + key, me])).rows[0];
  return { id: r.job_key, by: r.account_id, at: new Date(r.created_at).toISOString(), joined: !r.mine, request: r.request_id };
}
// ไม่ได้เริ่มงานเลย (credits ไม่พอ, AI ปิด): ปล่อยที่จอง ให้คนอื่นหรือครั้งถัดไปทำได้
const free = (db: Db, j: { request: string }) => db.query('delete from eco_office_jobs j where j.request_id = $1 and not exists (select 1 from eco_ai_calls c where c.id = j.request_id)', [j.request]);
type Got = { job: Job; r?: Answer };
async function once(db: Db, at: Space, kind: Kind, key: string, me: string, go: (request: string) => Promise<Answer>): Promise<Got> {
  const { request, ...job } = await take(db, at, kind, key, me); if (job.joined) return { job };
  const r = await go(request); if ('reason' in r) await free(db, { request }); return { job, r };
}
const need = (v: unknown, n: number, say: string) => { const t = str(v, n).trim(); if (!t) throw bad(say); return t; };
const rules = (r: unknown) => obj(r) ? { text: str(r.text, 600), from: list(r.from, 10).map((x) => str(x, 60)), to: list(r.to, 10).map((x) => str(x, 60)) } : undefined;
const crew = (v: unknown, know: number) => list(v, 20).filter(obj).map((a) => ({ key: str(a.key, 60), name: str(a.name, 60), duty: str(a.duty, 160), ...(know && a.knows ? { knows: str(a.knows, know) } : {}) }));
const files = (v: unknown, n: number) => list(v, 5).filter(obj).map((f) => ({ name: str(f.name, 80), text: str(f.text, n) })).filter((f) => f.text.trim());
const want = (b: Obj) => (b.prompt ? '\nคำกำชับของคน: ' + str(b.prompt, 1500) : '');

export async function brief(db: Db, env: Env, me: string, b: Obj): Promise<Got> {
  const id = rid(b.requestId), text = need(b.objective, 300, 'พิมพ์ Objective ก่อน'), room = need(b.room?.name, 60, 'ไม่รู้ว่าเป็นห้องไหน'), agents = crew(b.agents, 0);
  if (!agents.length) throw new Err(400, 'no_agents', 'ห้องนี้ยังไม่มี Agent ย้าย Agent เข้าห้องก่อน');
  const at = await editOf(db, me, b.ws);
  const got = await once(db, at, 'brief', id, me, (requestId) => think(db, env, { requestId, accountId: me, workspaceId: at.id, action: 'brief', text: 'Objective: ' + text + want(b), context: { workspace: at.name, room, rules: rules(b.rules), agents, files: files(b.files, 3000) } }));
  // แบ่งงานได้เฉพาะ Agent ที่อยู่ในห้องจริง
  if (got.r?.ok) { got.r.data = { ...got.r.data, assign: list(got.r.data.assign, 20).filter((x) => agents.some((a) => a.key === x?.key)) }; await db.query('update eco_ai_calls set result = $2 where id = $1', [me + ':' + id, JSON.stringify(got.r.data)]); }
  return got;
}
export async function meet(db: Db, env: Env, me: string, b: Obj): Promise<Got> {
  const id = rid(b.requestId), topic = need(b.topic, 120, 'พิมพ์หัวข้อประชุมก่อน');
  const rooms = list(b.rooms, 12).filter(obj).map((r) => ({ name: str(r.name, 40), rep: str(r.rep, 40), rules: rules(r.rules), out: str(r.out, 600) })).filter((r) => r.name && r.rep); if (!rooms.length) throw new Err(400, 'no_agents', 'ยังไม่มี Agent ในห้องทีม');
  const at = await editOf(db, me, b.ws);
  return once(db, at, 'meet', id, me, (requestId) => think(db, env, { requestId, accountId: me, workspaceId: at.id, action: 'meet', text: 'หัวข้อประชุม: ' + topic, context: { workspace: at.name, rooms } }));
}
export async function start(db: Db, env: Env, me: string, b: Obj): Promise<{ ok: true; job: Job } | { ok: false; reason: Reason }> {
  const id = rid(b.requestId), text = need(b.objective, 300, 'พิมพ์ Objective ก่อน'), room = need(b.room?.name, 60, 'ไม่รู้ว่าเป็นห้องไหน'), o = b.outline;
  if (!obj(o) || !list(o.steps, 1).length) throw bad('ต้องมี Outline ที่อนุมัติแล้วก่อนรัน');
  const at = await editOf(db, me, b.ws), agents = crew(b.agents, 1200); if (!agents.length) throw new Err(400, 'no_agents', 'ห้องนี้ยังไม่มี Agent ย้าย Agent เข้าห้องก่อน');
  const outline = { summary: str(o.summary, 800), steps: list(o.steps, 10).map((x) => str(x, 300)), assign: list(o.assign, 20).filter(obj).map((x) => ({ key: str(x.key, 60), task: str(x.task, 400) })) };
  const { request, ...job } = await take(db, at, 'run', id, me); if (job.joined) return { ok: true, job };
  await db.query('update eco_office_jobs set about = $2 where request_id = $1', [request, JSON.stringify({ objective: text, room })]);
  // Agent จาก GHOLA ทำส่วนของตัวเองก่อนผ่าน API ของเขา แล้วผลจริงถูกส่งให้ห้องรวมงาน · ตอบไม่ได้ = ไม่เริ่มงาน ไม่หัก credits
  const linked = list(b.agents, 20).filter((a) => obj(a) && a.link && agents.some((x) => x.key === a.key)); if (linked.length > 5) { await free(db, { request }); throw bad('หนึ่งห้องใช้ Agent จาก GHOLA ได้ไม่เกิน 5 ตัว'); }
  if (linked.length) try {
    const said = await Promise.all(linked.map((a) => askAgent(db, env as any, at, a.link, 'Objective: ' + text + want(b) + '\nห้อง: ' + room + '\nงานส่วนของคุณ: ' + (outline.assign.find((x) => x.key === a.key)?.task || outline.steps.join('\n')))));
    linked.forEach((a, i) => { const x: Obj = agents.find((y) => y.key === a.key)!; x.result = said[i]; });
  } catch (e) { await free(db, { request }); throw e; }
  const r = await submitRun(db, env, { deep: b.deep === true, requestId: request, accountId: me, workspaceId: at.id, text: 'ทำงานของห้อง ' + room + ' ให้ Objective นี้สำเร็จ: ' + text + want(b), context: { workspace: at.name, room, rules: rules(b.rules), agents, outline }, files: files(b.files, 20000) });
  if ('reason' in r) { await free(db, { request }); return r; } return { ok: true, job };
}
// หางานจาก Workspace: สมาชิกทุกคนถามผลได้ แม้คนสั่งปิดเครื่องไปแล้ว · ไม่ใช่สมาชิกได้ 404 จาก spaceOf
async function find(db: Db, me: string, ws: unknown, key: unknown) {
  const id = rid(key), at = await spaceOf(db, me, ws), j = (await db.query('select request_id, account_id, kind, created_at from eco_office_jobs where workspace_id = $1 and job_key = $2', [at.id, id])).rows[0];
  // งานที่ส่งก่อนมี 015 ยังไม่มีรายการจอง: รับผลได้เฉพาะคนที่สั่ง
  const o = j ?? (await db.query("select id as request_id, account_id, action as kind, at as created_at from eco_ai_calls where id = $1 and workspace_id = $2 and action in ('brief', 'run', 'meet')", [me + ':' + id, at.id])).rows[0];
  if (!o) throw new Err(404, 'not_found', 'ไม่พบงานนี้'); return { id, at, ...o } as { id: string; at: Space; request_id: string; account_id: string; kind: Kind; created_at: Date };
}
export type View = State & { id: string; by: string; at: string; end?: string };
async function view(db: Db, env: Env, j: Awaited<ReturnType<typeof find>>, s: State | null): Promise<View> {
  // ยังไม่มีงาน AI: เพิ่งจองและกำลังเริ่ม หรือ server หยุดก่อนเริ่ม (ยังไม่หัก credits)
  if (!s) s = Date.now() - +new Date(j.created_at) < 120_000 ? { state: 'run' } : { state: 'failed', reason: 'claude' };
  // เวลาจบมาจาก server ทุกเครื่องจึงได้ข้อมูลเหมือนกันเป๊ะ ไม่ชนกันตอนซิงก์
  const end = j.kind === 'run' && s.state === 'done' ? (await db.query('select done_at from eco_ai_batches where request_id = $1', [j.request_id])).rows[0]?.done_at : null;
  return { ...s, id: j.id, by: j.account_id, at: new Date(j.created_at).toISOString(), ...(end ? { end: new Date(end).toISOString() } : {}) };
}
async function look(db: Db, env: Env, j: Awaited<ReturnType<typeof find>>): Promise<State | null> {
  if (j.kind === 'run') {
    const s = await collect(db, env, j.request_id, j.account_id);
    if (s?.state === 'done') await keep(db, j, s.data);
    // เกิน 7 วันแล้วผลใน eco_ai_calls ถูกล้าง: เปิดจากผลงานที่เก็บถาวร
    if (s?.reason === 'expired') { const o = (await db.query('select r.body from eco_outcomes o join eco_outcome_rounds r on r.outcome_id = o.id and r.round = 1 where o.request_id = $1', [j.request_id])).rows[0]?.body; if (o) return { state: 'done', data: { summary: o.summary, files: o.sections.map((x: any) => ({ name: x.title, by: x.who, text: x.points[0] })) } }; }
    return s;
  }
  const read = async () => (await db.query('select status, reason, result, at from eco_ai_calls where id = $1', [j.request_id])).rows[0]; let c = await read();
  if (c?.status === 'open' && Date.now() - +new Date(c.at) > STALE) { await closeStale(db, env, j.account_id); c = await read(); }
  if (!c) return null; if (c.status === 'open' || (c.status === 'done' && !c.result && Date.now() - +new Date(c.at) < STALE)) return { state: 'run' };
  return c.status === 'done' ? c.result ? { state: 'done', data: c.result } : { state: 'failed', reason: 'expired' } : { state: 'failed', reason: c.reason };
}
// เก็บผลงานเข้า eco_outcomes ครั้งเดียวต่อคำขอ (016) · เนื้อหารูปแบบเดียวกับผลงานจาก Sandbox จึงแก้เป็นรอบต่อไปได้
async function keep(db: Db, j: { id: string; request_id: string; account_id: string; at: Space }, d: Obj) {
  const a = (await db.query('select about from eco_office_jobs where request_id = $1', [j.request_id])).rows[0]?.about, name = ((a?.objective ?? 'ผลงานจาก Office') + (a?.room ? ' · ' + a.room : '')).slice(0, 120);
  const body = { name, client: '', summary: String(d.summary ?? ''), sections: list(d.files, 40).map((f) => ({ title: String(f.name ?? ''), points: [String(f.text ?? '')], who: String(f.by ?? ''), ref: 0 })), missing: [] };
  await db.query("with o as (insert into eco_outcomes (workspace_id, kind, name, created_by, request_id, asset_id) values ($1,'template',$2,$3,$4,$6) on conflict do nothing returning id) insert into eco_outcome_rounds (outcome_id, round, why, body, request_id, account_id) select id, 1, 'รอบแรก', $5, $4, $3 from o", [j.at.id, name, j.account_id, j.request_id, JSON.stringify(body), 'of-' + j.id]);
}
export async function status(db: Db, env: Env, me: string, ws: unknown, key: unknown): Promise<View> { const j = await find(db, me, ws, key); return view(db, env, j, await look(db, env, j)); }
export async function cancel(db: Db, env: Env, me: string, ws: unknown, key: unknown): Promise<View> {
  const j = await find(db, me, ws, key); canEdit(j.at); if (j.kind !== 'run') throw new Err(400, 'bad_request', 'งานนี้ยกเลิกไม่ได้');
  if (me !== j.account_id && me !== j.at.owner) throw new Err(403, 'forbidden', 'ยกเลิกได้เฉพาะคนที่สั่ง หรือเจ้าของ Workspace');
  return view(db, env, j, await cancelRun(db, env, j.request_id, j.account_id));
}
