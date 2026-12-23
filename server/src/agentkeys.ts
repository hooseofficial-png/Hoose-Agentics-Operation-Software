// Agent จาก GHOLA: คุยผ่าน API ที่เผยแพร่ด้วย key ของผู้ใช้เท่านั้น (AGENTS.md) · key เข้ารหัสที่ server หน้าจอเห็นแค่รหัสลิงก์และ 4 ตัวท้าย
import { createHash } from 'node:crypto';
import { editOf, Err, type Q, type Space } from './space.ts';
import { seal, open, canSeal } from '../../lib/seal.ts';
type Env = Record<string, string | undefined>;
const KEY = /^hoose_ag_[A-Za-z0-9]{40}$/, ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i, MAX = 50;
const FN: Record<string, string> = { chat: 'ตอบคำถาม', summary: 'สรุป', draft: 'ร่างงาน', extract: 'ดึงข้อมูล', idea: 'เสนอไอเดีย' };
const str = (v: unknown, n: number) => typeof v === 'string' ? v.trim().slice(0, n) : '';
// ที่อยู่ของ API มาจากการตั้งค่าของ server ไม่เอาจากคำขอ กัน key ถูกส่งไปที่อื่น
export const apiUrl = (env: Env) => env.AGENT_API_URL || (env.VERCEL_ENV ? 'https://' + (env.VERCEL_ENV === 'production' ? env.VERCEL_PROJECT_PRODUCTION_URL : env.VERCEL_BRANCH_URL || env.VERCEL_URL) : 'http://127.0.0.1:' + (env.PORT || 3000)) + '/api/ghola/v1/agent';
async function call(env: Env, key: string, input?: string, ms = 15_000): Promise<any> {
  const r = await fetch(apiUrl(env), { method: input === undefined ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(ms), headers: { authorization: 'Bearer ' + key, 'x-hoose-app': 'QUARK', ...(env.VERCEL_AUTOMATION_BYPASS_SECRET ? { 'x-vercel-protection-bypass': env.VERCEL_AUTOMATION_BYPASS_SECRET } : {}), ...(input === undefined ? {} : { 'content-type': 'application/json' }) }, ...(input === undefined ? {} : { body: JSON.stringify({ input }) }) }).catch(() => null);
  const j: any = await r?.json().catch(() => null);
  if (!r || !j) throw new Err(502, 'agent_down', 'ติดต่อ GHOLA ไม่ได้ ลองใหม่อีกครั้ง');
  if (!r.ok) throw new Err(r.status === 401 ? 400 : r.status === 429 ? 429 : r.status === 403 ? 403 : 502, 'agent', 'GHOLA: ' + (str(j.error, 200) || 'เรียกใช้ไม่ได้'));
  return j;
}
export async function addKey(db: Q, env: Env, me: string, b: any) {
  const at = await editOf(db, me, b?.ws), key = str(b.key, 80); if (!KEY.test(key)) throw new Err(400, 'key', 'ใช้ได้เฉพาะ API key ของ Agent จาก GHOLA (ขึ้นต้นด้วย hoose_ag_)');
  if (!canSeal()) throw new Err(503, 'setup', 'ระบบยังเข้ารหัส key ไม่ได้ จึงยังไม่รับ key');
  const a = await call(env, key), name = str(a.name, 60); if (!name) throw new Err(502, 'agent', 'GHOLA ตอบกลับไม่ครบ ลองใหม่อีกครั้ง');
  const n = (await db.query('select count(*)::int as n from eco_agent_keys where owner_id = $1 and space_id = $2', [at.owner, at.space])).rows[0].n; if (n >= MAX) throw new Err(409, 'full', 'เชื่อมได้สูงสุด ' + MAX + ' ตัวต่อ Workspace');
  const ver = Number.isInteger(a.ver) && a.ver > 0 && a.ver < 1e6 ? a.ver : 1, r = (await db.query('insert into eco_agent_keys (owner_id, space_id, added_by, key_hash, key_enc, tail, name, ver) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (owner_id, space_id, key_hash) do nothing returning id', [at.owner, at.space, me, createHash('sha256').update(key).digest('hex'), seal(key), key.slice(-4), name, ver])).rows[0];
  if (!r) throw new Err(409, 'exists', 'Agent ตัวนี้อยู่ใน Workspace แล้ว');
  const can = (Array.isArray(a.functions) ? a.functions : []).map((x: unknown) => FN[String(x)]).filter(Boolean).slice(0, 6);
  return { id: r.id as string, name, ver, tail: key.slice(-4), can };
}
export async function dropKey(db: Q, me: string, ws: unknown, id: unknown) {
  const at = await editOf(db, me, ws); if (typeof id !== 'string' || !ID.test(id) || !(await db.query('delete from eco_agent_keys where id = $1 and owner_id = $2 and space_id = $3', [id, at.owner, at.space])).rowCount) throw new Err(404, 'not_found', 'ไม่พบ Agent นี้'); return { ok: true };
}
// ให้ Agent ทำงานส่วนของตัวเอง · ตอบไม่ได้ = บอกเหตุผล ห้ามให้ตัวอื่นแต่งแทน
export async function askAgent(db: Q, env: Env, at: Space, id: unknown, input: string): Promise<string> {
  const k = typeof id === 'string' && ID.test(id) ? (await db.query('select key_enc, name from eco_agent_keys where id = $1 and owner_id = $2 and space_id = $3', [id, at.owner, at.space])).rows[0] : null; if (!k) throw new Err(409, 'agent_gone', 'Agent จาก GHOLA ตัวนี้ไม่ได้เชื่อมอยู่แล้ว เอาออกจากห้องหรือ Import ใหม่');
  const r = await call(env, open(k.key_enc), input.slice(0, 20_000), 45_000), out = str(r.output, 6000); if (!out) throw new Err(502, 'agent', k.name + ' ไม่ได้ตอบอะไรกลับมา ลองใหม่อีกครั้ง'); return out;
}
