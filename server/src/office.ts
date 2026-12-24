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
  return once(db, at, 'meet', id, me, (requestId) => think(db, env, { requestId, accountId: me, workspaceId: at.id, action: 'meet', text: 'หัวข้อประชุม: ' + topic, context: { workspace: at.name, objective: goalOf(b.goal), rooms } }));
}
// ---- งานที่สั่ง (O-02.1): คำสั่งของคนเป็นโจทย์ · Objective เป็นบริบทเสริม ไม่มีก็สั่งได้
// b… = ตรวจว่าข้อมูลพอไหมและวางแผน · r… = ลงมือทำ เริ่มเองเมื่อข้อมูลพอ ภายในเพดานที่คนยอมรับตอนกดส่ง
const DETAIL: Record<string, string> = { purpose: 'จุดประสงค์', must: 'ข้อกำหนด', refs: 'ข้อมูลอ้างอิง', format: 'รูปแบบผลงาน', lang: 'ภาษา', avoid: 'ข้อห้าม', more: 'บริบทเพิ่มเติม' };
const goalOf = (g: unknown) => obj(g) && str(g.main, 300).trim() ? { main: str(g.main, 300), ...(str(g.sub, 200).trim() ? { department: str(g.sub, 200) } : {}) } : undefined;
function wordsOf(t: Obj): { title: string; text: string } {
  const title = need(t.text, 2000, 'พิมพ์คำสั่งงานก่อน'), more = obj(t.adv) ? Object.entries(DETAIL).flatMap(([k, n]) => { const x = str((t.adv as Obj)[k], 600).trim(); return x ? ['\n' + n + ': ' + x] : []; }) : [];
  const qa = list(t.qa, 9).filter(obj).filter((x) => str(x.q, 300).trim()).map((x) => '\nถามแล้ว: ' + str(x.q, 300) + '\nคนตอบ: ' + (str(x.a, 600).trim() || '(ไม่ได้ตอบ)'));
  return { title, text: 'คำสั่งงาน: ' + title + more.join('') + qa.join('') };
}
// คนตอบหรือข้ามคำถามไปแล้ว: เรื่องที่เลือกแทนได้ต้องเลือกเอง ไม่ถามวน · ข้อเท็จจริงยังห้ามแต่ง
const PICK = 'เรื่องที่เลือกแทนได้ (เช่น ขนาด แนว สี โทน ความยาว รูปแบบไฟล์) ให้เลือกค่าที่เหมาะกับงาน', FACT = 'ข้อเท็จจริงที่มีแต่คนรู้ (เช่น ตัวเลข ราคา วันที่ ชื่อ) ห้ามแต่ง';
const ASKED = '\nคนตอบคำถามไปแล้วหนึ่งรอบ ให้ ctas ว่าง เว้นแต่ขาดข้อมูลที่ทำให้ทำงานไม่ได้เลย · ' + PICK + ' แล้วเขียนใน steps ว่าเลือกอะไร · ' + FACT;
const FORCED = '\nคนอ่านคำถามแล้วและเลือกให้เริ่มเลยด้วยข้อมูลที่มี · ต้องส่งผลงานที่ใช้ได้จริงตามคำสั่ง ห้ามส่งรายการคำถาม แบบฟอร์มเปล่า หรือโครงเปล่าแทนผลงาน และข้ามขั้นตอนใน outline ที่รอคำตอบ · ' + PICK + ' แล้วทำต่อให้จบ · ' + FACT + ' ให้เว้นช่อง [ใส่...] ไว้เฉพาะจุดนั้น · ปิดท้ายไฟล์ด้วยหัวข้อ "สมมติฐานที่ใช้" บอกทุกอย่างที่เลือกแทนคน';
// solo = สั่งรายตัว ส่งผลตรงถึงผู้ใช้ · ไม่ใช่ = Chief ของห้องแบ่งงานและรวมผล
const castOf = (t: Obj, room: string, agents: { key: string; name: string }[]) => { if (t.solo === true && agents.length !== 1) throw bad('สั่งรายตัวต้องมี Agent ตัวเดียว'); const solo = t.solo === true;
  // หลายแผนกได้คำสั่งเดียวกัน: แต่ละแผนกต้องรู้ว่าแผนกอื่นทำส่วนของตัวเองอยู่
  const mates = solo ? [] : [...new Set(list(t.mates, 12).map((x) => str(x, 60).trim()).filter((x) => x && x !== room))];
  const split = mates.length ? 'คำสั่งนี้ส่งให้แผนก ' + mates.join(', ') + ' แล้วด้วย แต่ละแผนกวางแผน ถาม และส่งผลของตัวเอง · ห้อง ' + room + ' วางแผน ถาม และส่งเฉพาะส่วนของตัวเอง ห้ามทำส่วนของแผนกอื่น ห้ามถามข้อมูลที่ใช้เฉพาะส่วนของเขา และไม่ต้องรายงานเรื่องของเขา · ถ้าคำสั่งไม่ได้แบ่งส่วนไว้ ให้ทำเฉพาะด้านที่ห้องนี้เชี่ยวชาญ\n' : '';
  return { split, ask: split + (solo ? 'งานนี้สั่งตรงถึง ' + agents[0].name + ' ทำคนเดียวและส่งผลถึงผู้สั่ง\n' : 'งานนี้สั่งทั้งห้อง ' + room + ' ให้ ' + (agents.find((a) => a.key === t.lead)?.name ?? agents[0].name) + ' เป็นหัวหน้าแบ่งงานและรวมผล\n'), about: solo ? agents[0].name : room }; };
const costOf = async (db: Db, ids: string[]) => { const r = (await db.query('select id, credits from eco_ai_actions where id = any($1)', [ids])).rows; return ids.reduce((n, i) => n + (r.find((x) => x.id === i)?.credits ?? 0), 0); };
// credits ที่งานนี้ใช้ไปแล้วทุกครั้งที่ถามและทำ ไม่นับที่คืนแล้ว และไม่นับคำขอเดียวกันที่อีกเครื่องเพิ่งส่ง
const spentOn = async (db: Db, at: Space, key: string) => (await db.query("select coalesce(sum(c.credits), 0)::int as n from eco_office_jobs j join eco_ai_calls c on c.id = j.request_id where j.workspace_id = $1 and j.slot = any($2) and j.job_key <> $3 and c.status in ('open', 'done')", [at.id, ['b', 'r'].map((k) => k + key.slice(1).replace(/-\d+$/, '')), key])).rows[0].n as number;
async function within(db: Db, at: Space, key: string, budget: unknown, next: number) {
  if (!Number.isInteger(budget) || (budget as number) < 1 || (budget as number) > 1000) throw bad('ต้องมีเพดาน credits ที่คุณยอมรับ');
  const all = await spentOn(db, at, key) + next; if (all > (budget as number)) throw new Err(409, 'cap', 'งานนี้ต้องใช้รวม ' + all + ' credits เกินเพดาน ' + budget + ' ที่ยอมรับไว้', { need: all });
}
const taskKey = (v: unknown, k: 'b' | 'r') => { const id = rid(v); if (!new RegExp('^' + k + 't\\w+-\\d+$').test(id)) throw bad('คำขอไม่ถูกต้อง โหลดหน้าใหม่แล้วลองอีกครั้ง'); return id; };
const QUICK = 10_000;

export async function task(db: Db, env: Env, me: string, b: Obj, who: { plan: string; credits: number }): Promise<Got> {
  const id = taskKey(b.requestId, 'b'), t = obj(b.task) ? b.task : {}, w = wordsOf(t), room = need(b.room?.name, 60, 'ไม่รู้ว่าเป็นห้องไหน'), agents = crew(b.agents, 0), t0 = Date.now();
  if (!agents.length) throw new Err(400, 'no_agents', 'ห้องนี้ยังไม่มี Agent ย้าย Agent เข้าห้องก่อน');
  const cast = castOf(t, room, agents), at = await editOf(db, me, b.ws), next = await costOf(db, ['brief', b.deep === true ? 'run_pro' : 'run']);
  // งานเดิมที่ส่งซ้ำต้องได้งานเดิม ไม่ใช่ข้อผิดพลาดเรื่องเพดาน
  const seen = (await db.query('select 1 from eco_office_jobs where workspace_id = $1 and job_key = $2', [at.id, id])).rows.length;
  if (!seen) { await within(db, at, id, b.budget, next); if (who.plan !== 'owner' && who.credits < next) return { job: { id, by: me, at: new Date().toISOString(), joined: false }, r: { ok: false, reason: 'credits' } }; }
  const goal = goalOf(b.goal), docs = files(b.files, 20000);
  const got = await once(db, at, 'brief', id, me, async (requestId) => {
    // เก็บคำสั่งชุดเดียวกับที่ใช้วางแผน: เปลี่ยน Objective หรือปิดเครื่องระหว่างนี้ งานยังทำตามคำสั่งเดิม
    await db.query('update eco_office_jobs set about = $2 where request_id = $1', [requestId, JSON.stringify({ order: { ws: b.ws, task: t, room: { name: room }, agents: list(b.agents, 20), rules: b.rules, goal: b.goal, files: docs, deep: b.deep === true, budget: b.budget } })]);
    return think(db, env, { requestId, accountId: me, workspaceId: at.id, action: 'brief', text: cast.ask + w.text + (list(t.qa, 1).length ? ASKED : ''), context: { workspace: at.name, room, objective: goal, rules: rules(b.rules), agents, files: docs.map((f) => { const n = Math.floor(2500 / docs.length); return { name: f.name, text: f.text.slice(0, n), ...(f.text.length > n ? { note: 'ตอนต้นของไฟล์เท่านั้น ตอนลงมือทำจะได้อ่านทั้งไฟล์' } : {}) }; }) },
      after: (d) => ({ ...d, ctas: list(d.ctas, 3).map((x) => str(x, 300).trim()).filter(Boolean), steps: list(d.steps, 10).length ? d.steps : [w.title.slice(0, 300)], assign: list(d.assign, 20).filter((x) => agents.some((a) => a.key === x?.key)) }) });
  });
  // ยังไม่เริ่ม (ต้องถามคน หรือวางแผนไม่สำเร็จ): ไม่เก็บคำสั่งและไฟล์ไว้ที่ server
  if (got.r && !(got.r.ok && !got.r.data.ctas.length)) await db.query('update eco_office_jobs set about = null where request_id = $1', [me + ':' + id]);
  // ข้อมูลพอ: เริ่มเลยถ้ายังมีเวลาในคำขอนี้ ไม่ทันก็เริ่มตอนมีคนถามผล (go) ได้งานเดียวกัน
  if (got.r?.ok && !got.r.data.ctas.length && Date.now() - t0 < QUICK && !list(b.agents, 20).some((a) => a?.link)) await go(db, env, at, 'r' + id.slice(1)).catch((e) => { if (!(e instanceof Err)) console.error('[office] เริ่มงานต่อไม่ได้ จะลองใหม่ตอนถามผล', e.message); });
  return got;
}
// แผนพร้อมแล้วแต่ยังไม่มีใครเริ่ม: ทำต่อในนามคนสั่ง ซึ่งยอมรับค่าใช้จ่ายไว้แล้ว · null = ไม่ใช่งานแบบนี้
async function go(db: Db, env: Env, at: Space, key: string): Promise<{ by: string; at: string; reason?: string; say?: string } | null> {
  if (!/^rt\w+-\d+$/.test(key)) return null;
  const j = (await db.query("select j.request_id, j.account_id, j.created_at, j.about, c.result from eco_office_jobs j join eco_ai_calls c on c.id = j.request_id where j.workspace_id = $1 and j.job_key = $2 and j.kind = 'brief' and c.status = 'done'", [at.id, 'b' + key.slice(1)])).rows[0], o = j?.about?.order;
  if (!j) return null; const base = { by: j.account_id as string, at: new Date(j.created_at).toISOString() };
  if (j.about?.stop) return { ...base, ...j.about.stop }; if (!o || !j.result || list(j.result.ctas, 1).length) return null;
  const close = (stop?: { reason: string; say?: string }) => db.query('update eco_office_jobs set about = $2 where request_id = $1', [j.request_id, stop ? JSON.stringify({ stop }) : null]);
  try {
    const r = await start(db, env, j.account_id, { ...o, requestId: key, outline: j.result });
    if ('job' in r) { await close(); return { ...base, by: r.job.by, at: r.job.at }; } await close({ reason: r.reason }); return { ...base, reason: r.reason };
  } catch (e) { if (!(e instanceof Err)) throw e; const stop = { reason: e.code, say: e.message }; await close(stop); return { ...base, ...stop }; }
}

export async function start(db: Db, env: Env, me: string, b: Obj): Promise<{ ok: true; job: Job } | { ok: false; reason: Reason }> {
  const own = obj(b.task) ? b.task : null, id = own ? taskKey(b.requestId, 'r') : rid(b.requestId), room = need(b.room?.name, 60, 'ไม่รู้ว่าเป็นห้องไหน'), o = b.outline;
  const w = own ? wordsOf(own) : (() => { const t = need(b.objective, 300, 'พิมพ์ Objective ก่อน'); return { title: t, text: 'Objective: ' + t + want(b) }; })();
  if (!obj(o) || !list(o.steps, 1).length) throw bad(own ? 'งานนี้ยังไม่มีแผน ส่งคำสั่งใหม่อีกครั้ง' : 'ต้องมี Outline ที่อนุมัติแล้วก่อนรัน');
  const at = await editOf(db, me, b.ws), agents = crew(b.agents, 1200); if (!agents.length) throw new Err(400, 'no_agents', 'ห้องนี้ยังไม่มี Agent ย้าย Agent เข้าห้องก่อน');
  const cast = own ? castOf(own, room, agents) : { split: '', ask: 'ทำงานของห้อง ' + room + ' ให้ Objective นี้สำเร็จ\n', about: room };
  // ข้ามคำถาม: บอก Claude ว่าคนเลือกให้เริ่มเลย และยังมีเรื่องไหนที่ไม่มีคำตอบ
  const forced = own?.force === true ? FORCED : '';
  const outline = { summary: str(o.summary, 800), steps: list(o.steps, 10).map((x) => str(x, 300)), assign: list(o.assign, 20).filter(obj).map((x) => ({ key: str(x.key, 60), task: str(x.task, 400) })) };
  if (own && !(await db.query('select 1 from eco_office_jobs where workspace_id = $1 and job_key = $2', [at.id, id])).rows.length) await within(db, at, id, b.budget, await costOf(db, [b.deep === true ? 'run_pro' : 'run']));
  const { request, ...job } = await take(db, at, 'run', id, me); if (job.joined) return { ok: true, job };
  await db.query('update eco_office_jobs set about = $2 where request_id = $1', [request, JSON.stringify({ objective: w.title.slice(0, 300), room: cast.about })]);
  // Agent จาก GHOLA ทำส่วนของตัวเองก่อนผ่าน API ของเขา แล้วผลจริงถูกส่งให้ห้องรวมงาน · ตอบไม่ได้ = ไม่เริ่มงาน ไม่หัก credits
  const linked = list(b.agents, 20).filter((a) => obj(a) && a.link && agents.some((x) => x.key === a.key)); if (linked.length > 5) { await free(db, { request }); throw bad('หนึ่งห้องใช้ Agent จาก GHOLA ได้ไม่เกิน 5 ตัว'); }
  if (linked.length) try {
    const said = await Promise.all(linked.map((a) => askAgent(db, env as any, at, a.link, cast.split + w.text + forced + '\nห้อง: ' + room + '\nงานส่วนของคุณ: ' + (outline.assign.find((x) => x.key === a.key)?.task || outline.steps.join('\n')))));
    linked.forEach((a, i) => { const x: Obj = agents.find((y) => y.key === a.key)!; x.result = said[i]; });
  } catch (e) { await free(db, { request }); throw e; }
  const r = await submitRun(db, env, { deep: b.deep === true, requestId: request, accountId: me, workspaceId: at.id, text: cast.ask + w.text + forced, context: { workspace: at.name, room, ...(own ? { objective: goalOf(b.goal) } : {}), rules: rules(b.rules), agents, outline }, files: files(b.files, 20000) });
  if ('reason' in r) { await free(db, { request }); return r; } return { ok: true, job };
}
// หางานจาก Workspace: สมาชิกทุกคนถามผลได้ แม้คนสั่งปิดเครื่องไปแล้ว · ไม่ใช่สมาชิกได้ 404 จาก spaceOf
async function find(db: Db, me: string, ws: unknown, key: unknown) {
  const id = rid(key), at = await spaceOf(db, me, ws), j = (await db.query('select request_id, account_id, kind, created_at from eco_office_jobs where workspace_id = $1 and job_key = $2', [at.id, id])).rows[0];
  // งานที่ส่งก่อนมี 015 ยังไม่มีรายการจอง: รับผลได้เฉพาะคนที่สั่ง
  const o = j ?? (await db.query("select id as request_id, account_id, action as kind, at as created_at from eco_ai_calls where id = $1 and workspace_id = $2 and action in ('brief', 'run', 'meet')", [me + ':' + id, at.id])).rows[0];
  if (!o) throw new Err(404, 'not_found', 'ไม่พบงานนี้'); return { id, at, ...o } as { id: string; at: Space; request_id: string; account_id: string; kind: Kind; created_at: Date };
}
export type View = State & { id: string; by: string; at: string; end?: string; say?: string };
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
export async function status(db: Db, env: Env, me: string, ws: unknown, key: unknown): Promise<View> {
  let j; try { j = await find(db, me, ws, key); } catch (e) {
    // แผนเสร็จแล้วแต่ยังไม่ได้เริ่ม (คนสั่งปิดหน้าไปก่อน): เริ่มให้ตอนนี้
    if (!(e instanceof Err) || e.code !== 'not_found') throw e; const at = await spaceOf(db, me, ws), g = await go(db, env, at, String(key)); 
    if (g?.reason) return { state: 'failed', reason: g.reason, ...(g.say ? { say: g.say } : {}), id: String(key), by: g.by, at: g.at }; j = await find(db, me, ws, key);
  }
  return view(db, env, j, await look(db, env, j));
}
export async function cancel(db: Db, env: Env, me: string, ws: unknown, key: unknown): Promise<View> {
  const j = await find(db, me, ws, key); canEdit(j.at); if (j.kind !== 'run') throw new Err(400, 'bad_request', 'งานนี้ยกเลิกไม่ได้');
  if (me !== j.account_id && me !== j.at.owner) throw new Err(403, 'forbidden', 'ยกเลิกได้เฉพาะคนที่สั่ง หรือเจ้าของ Workspace');
  return view(db, env, j, await cancelRun(db, env, j.request_id, j.account_id));
}
