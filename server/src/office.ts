// ออฟฟิศ: ตรวจข้อมูลที่หน้าจอส่งมา ผูกกับ Workspace จริง แล้วส่งให้ Claude · ไม่มีคำตอบจากกฎ
import { think, type Answer, type Db, type Env, type Reason } from './brain.ts';
import { submitRun, collect, cancelRun, type State } from './batch.ts';
import { spaceOf, Err } from './space.ts';
type Obj = Record<string, any>;
const str = (v: unknown, n: number) => typeof v === 'string' ? v.slice(0, n) : '', list = (v: unknown, n: number): any[] => Array.isArray(v) ? v.slice(0, n) : [], obj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const bad = (say: string) => new Err(400, 'bad_request', say);
const rid = (me: string, v: unknown) => { if (typeof v !== 'string' || !/^[\w-]{8,64}$/.test(v)) throw bad('คำขอไม่ถูกต้อง โหลดหน้าใหม่แล้วลองอีกครั้ง'); return me + ':' + v; };
const need = (v: unknown, n: number, say: string) => { const t = str(v, n).trim(); if (!t) throw bad(say); return t; };
const rules = (r: unknown) => obj(r) ? { text: str(r.text, 600), from: list(r.from, 10).map((x) => str(x, 60)), to: list(r.to, 10).map((x) => str(x, 60)) } : undefined;
const crew = (v: unknown, know: number) => list(v, 20).filter(obj).map((a) => ({ key: str(a.key, 60), name: str(a.name, 60), duty: str(a.duty, 160), ...(know && a.knows ? { knows: str(a.knows, know) } : {}) }));
const files = (v: unknown, n: number) => list(v, 5).filter(obj).map((f) => ({ name: str(f.name, 80), text: str(f.text, n) })).filter((f) => f.text.trim());
const want = (b: Obj) => (b.prompt ? '\nคำกำชับของคน: ' + str(b.prompt, 1500) : '');

export async function brief(db: Db, env: Env, me: string, b: Obj): Promise<Answer> {
  const id = rid(me, b.requestId), text = need(b.objective, 300, 'พิมพ์ Objective ก่อน'), room = need(b.room?.name, 60, 'ไม่รู้ว่าเป็นห้องไหน'), agents = crew(b.agents, 0);
  if (!agents.length) throw new Err(400, 'no_agents', 'ห้องนี้ยังไม่มี Agent ย้าย Agent เข้าห้องก่อน');
  const at = await spaceOf(db, me, b.ws);
  const r = await think(db, env, { requestId: id, accountId: me, workspaceId: at.id, action: 'brief', text: 'Objective: ' + text + want(b), context: { workspace: at.name, room, rules: rules(b.rules), agents, files: files(b.files, 3000) } });
  // แบ่งงานได้เฉพาะ Agent ที่อยู่ในห้องจริง
  if (r.ok) r.data = { ...r.data, assign: list(r.data.assign, 20).filter((x) => agents.some((a) => a.key === x?.key)) };
  return r;
}
export async function meet(db: Db, env: Env, me: string, b: Obj): Promise<Answer> {
  const id = rid(me, b.requestId), topic = need(b.topic, 120, 'พิมพ์หัวข้อประชุมก่อน');
  const rooms = list(b.rooms, 12).filter(obj).map((r) => ({ name: str(r.name, 40), rep: str(r.rep, 40), rules: rules(r.rules), out: str(r.out, 600) })).filter((r) => r.name && r.rep); if (!rooms.length) throw new Err(400, 'no_agents', 'ยังไม่มี Agent ในห้องทีม');
  const at = await spaceOf(db, me, b.ws);
  return think(db, env, { requestId: id, accountId: me, workspaceId: at.id, action: 'meet', text: 'หัวข้อประชุม: ' + topic, context: { workspace: at.name, rooms } });
}
export async function start(db: Db, env: Env, me: string, b: Obj): Promise<{ ok: true } | { ok: false; reason: Reason }> {
  const id = rid(me, b.requestId), text = need(b.objective, 300, 'พิมพ์ Objective ก่อน'), room = need(b.room?.name, 60, 'ไม่รู้ว่าเป็นห้องไหน'), o = b.outline;
  if (!obj(o) || !list(o.steps, 1).length) throw bad('ต้องมี Outline ที่อนุมัติแล้วก่อนรัน');
  const at = await spaceOf(db, me, b.ws), agents = crew(b.agents, 1200); if (!agents.length) throw new Err(400, 'no_agents', 'ห้องนี้ยังไม่มี Agent ย้าย Agent เข้าห้องก่อน');
  const outline = { summary: str(o.summary, 800), steps: list(o.steps, 10).map((x) => str(x, 300)), assign: list(o.assign, 20).filter(obj).map((x) => ({ key: str(x.key, 60), task: str(x.task, 400) })) };
  const r = await submitRun(db, env, { requestId: id, accountId: me, workspaceId: at.id, text: 'ทำงานของห้อง ' + room + ' ให้ Objective นี้สำเร็จ: ' + text + want(b), context: { workspace: at.name, room, rules: rules(b.rules), agents, outline }, files: files(b.files, 20000) });
  // ส่งซ้ำด้วยรหัสเดิม = งานเดิม ไม่สร้างงานใหม่และไม่หัก credits ซ้ำ
  return 'reason' in r && r.reason === 'duplicate' && await collect(db, env, id, me) ? { ok: true } : r;
}
const mine = async (s: Promise<State | null>) => { const r = await s; if (!r) throw new Err(404, 'not_found', 'ไม่พบงานนี้'); return r; };
export const status = (db: Db, env: Env, me: string, id: unknown) => mine(collect(db, env, rid(me, id), me));
export const cancel = (db: Db, env: Env, me: string, id: unknown) => mine(cancelRun(db, env, rid(me, id), me));
