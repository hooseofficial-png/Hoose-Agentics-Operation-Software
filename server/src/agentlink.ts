// QUARK เรียก Agent จากภายนอกผ่าน Agent API ที่เผยแพร่เท่านั้น: HTTPS + Bearer key เหมือนแอปทั่วไป
// ไม่ import โค้ดหรือฐานของอีกแอป · ปลายทางล่ม = บอกว่าใช้ไม่ได้ ไม่มีทางสำรอง
import { createHash } from 'node:crypto';
import { seal, open } from '../../lib/seal.ts';
import { Err, type Q } from './space.ts';
import { mask } from './brain.ts';
export type Card = { name: string; kind: string; role: string; can: string[]; level: number; ver: number };
type Got = { ok: true; body: any } | { ok: false; status: number; code: string; down: boolean };
const KEY = /^hoose_ag_[A-Za-z0-9]{40}$/, UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const s = (v: unknown, n: number) => typeof v === 'string' ? v.slice(0, n) : '', sha = (t: string) => createHash('sha256').update(t).digest('hex');
const okKey = (v: unknown) => { const k = String(v ?? '').trim(); if (/^hoose_pk_/.test(k)) throw new Err(400, 'key', 'key นี้เป็นแบบหน้าเว็บ ใช้ที่นี่ไม่ได้'); if (!KEY.test(k)) throw new Err(400, 'key', 'key ไม่ถูกต้อง'); return k; };

// POST ไม่ลองซ้ำเอง เพราะปลายทางคิดเงินต่อครั้ง และเรายังไม่รู้ว่าครั้งแรกทำไปแล้วหรือยัง
async function call(base: string, key: string, at: string, ms: number, input?: string, once?: string): Promise<Got> {
  try {
    const r = await fetch(base + '/api/ghola/v1/agent', { method: input === undefined ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(ms), headers: { authorization: 'Bearer ' + key, 'x-hoose-app': encodeURIComponent(at.slice(0, 60)), ...(input === undefined ? {} : { 'content-type': 'application/json' }), ...(once ? { 'idempotency-key': once } : {}) }, ...(input === undefined ? {} : { body: JSON.stringify({ input }) }) });
    const body: any = await r.json().catch(() => null); if (r.ok && body && typeof body === 'object') return { ok: true, body };
    return { ok: false, status: r.status, code: s(body?.code, 40), down: r.ok || r.status >= 500 || r.status === 429 || r.status === 404 };
  } catch { return { ok: false, status: 0, code: 'down', down: true }; }
}
const why = (r: { status: number; code: string }) => r.status === 401 ? 'key ถูกยกเลิกหรือหมดอายุ' : r.code === 'inactive' ? 'Agent ปิดใช้งานอยู่' : r.status === 409 ? 'คำขอนี้ส่งไปแล้ว' : r.status === 402 ? 'credits ของ Agent นี้ไม่พอ' : r.status === 429 ? 'เรียกถี่เกินไป' : r.status === 403 ? 'key ไม่มีสิทธิ์ใช้งานนี้' : r.status === 400 ? 'Agent ไม่รับข้อมูลนี้' : 'ปลายทางไม่พร้อม';
const card = (b: any): Card => ({ name: s(b.name, 40) || 'Agent', kind: s(b.kind, 10), role: s(b.about, 300) || s(b.name, 40), can: (Array.isArray(b.can) ? b.can : []).filter((x: unknown) => typeof x === 'string').map((x: string) => x.slice(0, 80)).slice(0, 12), level: Number.isInteger(b.level) ? b.level : 1, ver: Number.isInteger(b.ver) ? b.ver : 1 });

export async function check(base: string, key: unknown) {
  const r = await call(base, okKey(key), 'QUARK', 10_000); if (r.ok === false) throw new Err(r.down ? 502 : r.status === 401 ? 404 : r.status, r.down ? 'down' : 'key', why(r));
  return { ...card(r.body), active: true };
}
export async function link(db: Q, me: string, base: string, key: unknown) {
  const c = await check(base, key), k = okKey(key);
  if ((await db.query('select count(*)::int n from eco_agent_links where account_id = $1 and key_hash <> $2', [me, sha(k)])).rows[0].n >= 50) throw new Err(409, 'limit', 'เชื่อม Agent ภายนอกได้สูงสุด 50 ตัว');
  const r = (await db.query('insert into eco_agent_links (account_id, key_hash, key_box, card, checked_at) values ($1,$2,$3,$4,now()) on conflict (account_id, key_hash) do update set key_box = excluded.key_box, card = excluded.card, checked_at = now() returning id', [me, sha(k), seal(k), JSON.stringify(c)])).rows[0]; return { id: r.id, ...c };
}
// เปิดแอปแล้วถามข้อมูลล่าสุดจากปลายทาง · ติดต่อไม่ได้ = down ใช้ข้อมูลที่จำไว้ ไม่ตัดสินว่า key เสีย
export async function links(db: Q, me: string, base: string) {
  const l = (await db.query('select id, key_box, card, checked_at > now() - interval \'1 minute\' as fresh from eco_agent_links where account_id = $1 order by created_at limit 50', [me])).rows;
  return { links: await Promise.all(l.map(async (x) => { if (x.fresh) return { id: x.id, live: true, down: false, ...x.card }; const r = await call(base, open(x.key_box), 'QUARK', 8_000);
    if (r.ok === true) { const c = { ...card(r.body), active: true }; await db.query('update eco_agent_links set card = $2, checked_at = now() where id = $1', [x.id, JSON.stringify(c)]); return { id: x.id, live: true, down: false, ...c }; }
    return { id: x.id, ...x.card, live: r.status !== 401, active: r.code !== 'inactive' && r.status !== 401, down: r.down }; })) };
}
export async function unlink(db: Q, me: string, id: unknown) { if (!UUID.test(String(id)) || !(await db.query('delete from eco_agent_links where id = $1 and account_id = $2 returning id', [id, me])).rows.length) throw new Err(404, 'not_found', 'ไม่พบ Agent ที่เชื่อมไว้'); return { ok: true }; }
// ให้ Agent ทำงานจริง 1 ครั้ง ส่งเฉพาะคำสั่งที่ปิดข้อมูลส่วนตัวแล้ว · ได้คืนเฉพาะผลลัพธ์
export async function runAgent(db: Q, me: string, base: string, id: unknown, text: string, at: string, rid: string, ms = 25_000): Promise<{ result: string } | { off: string }> {
  const x = UUID.test(String(id)) ? (await db.query('select key_box from eco_agent_links where id = $1 and account_id = $2', [id, me])).rows[0] : null; if (!x) return { off: 'ยังไม่ได้เชื่อมในบัญชีนี้ วาง key ใหม่ในหน้า Agents' };
  const r = await call(base, open(x.key_box), 'QUARK · ' + (at || 'Workspace'), ms, mask(text).slice(0, 8000), sha(me + ':' + rid + ':' + id).slice(0, 40)); if (r.ok === false) return { off: why(r) };
  const out = s(r.body.output, 6000).trim(); return out ? { result: out } : { off: 'Agent ไม่ได้ส่งผลลัพธ์' };
}
