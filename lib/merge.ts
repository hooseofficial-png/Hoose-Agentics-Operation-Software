// รวม Workspace ที่ถูกแก้จากสองที่: เทียบกับรุ่นที่ทั้งสองฝั่งเคยเห็นตรงกัน (base)
// แก้คนละชิ้นรวมให้เอง · แก้ชิ้นเดียวกันไม่ตรงกัน = clash ให้คนตัดสิน · ไม่มีการทิ้งงานเงียบ ๆ
export type Sum = { k: string; m?: Record<string, string> };   // k = ลายนิ้วมือทั้งก้อน · m = ลายนิ้วมือรายชิ้น
export type Sums = Record<string, Sum>;
export type Clash = { key: string; id?: string; name: string };
type Obj = Record<string, any>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
// เรียงชื่อช่องก่อนเสมอ เพราะ Postgres (jsonb) คืนลำดับช่องไม่เหมือนที่ส่งไป
export const canon = (x: any): string => Array.isArray(x) ? '[' + x.map((v) => canon(v === undefined ? null : v)).join(',') + ']' : isObj(x) ? '{' + Object.keys(x).filter((k) => x[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canon(x[k])).join(',') + '}' : JSON.stringify(x) ?? 'null';
export const same = (a: unknown, b: unknown) => canon(a) === canon(b);
function hash(s: string) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }
// ชิ้นย่อยที่รวมกันได้: รายการที่ทุกตัวมี id ไม่ซ้ำ หรือ object ที่ใช้ชื่อช่องเป็น id
const items = (x: any): [string, any][] | null => {
  if (Array.isArray(x)) { const ids = x.map((v) => isObj(v) && typeof v.id === 'string' ? v.id : ''); return ids.every(Boolean) && new Set(ids).size === ids.length ? x.map((v, i) => [ids[i], v]) : null; }
  return isObj(x) ? Object.entries(x).filter(([, v]) => v !== undefined) : null;
};
const sum = (x: any): Sum => { const l = items(x); return { k: hash(canon(x)), ...(l ? { m: Object.fromEntries(l.map(([i, v]) => [i, hash(canon(v))])) } : {}) }; };
export const sums = (s: Obj): Sums => Object.fromEntries(Object.entries(s ?? {}).filter(([, v]) => v !== undefined).map(([k, v]) => [k, sum(v)]));
const empty = (x: any) => x == null || x === '' || x === 0 || x === false || (typeof x === 'object' && !Object.keys(x).length);
// ค่าที่ระบบจดเอง ไม่ใช่งานของคน: ชนกันแล้วใช้ของเครื่องนี้ ไม่ต้องถาม
export const AUTO = new Set(['notes', 'members', 'jan', 'mind', 'rank', 'care', 'swept', 'desk', 'sfold', 'go', 'real', 'fresh', 'sessions', 'joined', 'office.cur', 'office.known', 'dash']);
export const dirty = (local: Obj, base?: Sums) => { if (!base) return true; const now = sums(local); return Object.keys({ ...now, ...base }).some((k) => now[k]?.k !== base[k]?.k && !(base[k] === undefined && empty(local[k]))); };

export function merge(local: Obj, server: Obj, base: Sums = {}, prefer?: 'mine' | 'theirs'): { data: Obj; clash: Clash[] } {
  const data: Obj = {}, clash: Clash[] = [], L = sums(local), S = sums(server);
  // งานห้องที่สองคนกดพร้อมกัน: server ให้เป็นงานเดียวอยู่แล้ว จึงใช้ฝั่งที่ไปไกลกว่า ไม่ต้องถามคน
  const STEP: Record<string, number> = { outline: 1, run: 1, done: 2 }, RANK: Record<string, number> = { outline: 1, ask: 2, run: 2, fail: 3, done: 3, off: 4 };
  // งานที่สั่ง (มี room): คำสั่งไม่เปลี่ยนหลังส่ง ต่างกันแค่ขั้น ใช้ครั้งที่ใหม่กว่า แล้วขั้นที่ไกลกว่า · เท่ากันใช้ของ server
  const step = (x: any) => (x.phase === 'done' ? 1e6 : (x.n ?? 0) * 10) + (RANK[x.phase] ?? 0), task = (l: any, s: any) => l?.room && s?.room && l.oid === s.oid && RANK[l.phase] && RANK[s.phase] ? step(l) > step(s) ? l : s : null;
  const far = (l: any, s: any) => task(l, s) ?? (l?.oid && l.oid === s?.oid && STEP[l.phase] && STEP[s.phase] && ((l.phase === 'outline') === (s.phase === 'outline')) ? STEP[l.phase] > STEP[s.phase] ? l : s : null);
  const pick = (key: string, l: any, s: any, id?: string) => { const f = key === 'work' && far(l, s); if (f) return f; if (AUTO.has(key) || AUTO.has(key + '.' + id)) return l ?? s; if (!prefer) clash.push({ key, id, name: String((l ?? s)?.name ?? (l ?? s)?.title ?? id ?? '').slice(0, 60) }); return prefer === 'theirs' ? s : l; };
  for (const key of Object.keys({ ...server, ...local })) {
    const l = local[key], s = server[key], b = base[key], put = (v: any) => { if (v !== undefined) data[key] = v; };
    if (L[key]?.k === S[key]?.k) { put(s); continue; }
    if (L[key]?.k === b?.k || (!b && empty(l))) { put(s); continue; }
    if (S[key]?.k === b?.k || (!b && empty(s))) { put(l); continue; }
    const li = items(l), si = items(s);
    if (!li || !si || Array.isArray(l) !== Array.isArray(s) || (b && !b.m)) { put(pick(key, l, s)); continue; }
    const lm = new Map(li), sm = new Map(si), B = b?.m ?? {}, out = new Map<string, any>();
    for (const id of new Set([...lm.keys(), ...sm.keys()])) {
      const lh = L[key].m![id], sh = S[key].m![id], bh = B[id]; let v: any;
      if (lh === sh || lh === bh) v = sm.get(id); else if (sh === bh) v = lm.get(id); else v = pick(key, lm.get(id), sm.get(id), id);
      if (v !== undefined) out.set(id, v);
    }
    if (!Array.isArray(l)) { data[key] = Object.fromEntries(out); continue; }
    // ลำดับตามเครื่องนี้ · ของใหม่จากอีกฝั่งอยู่หัวหรือท้ายเหมือนที่ฝั่งนั้นวาง
    const known = new Set(lm.keys()), at = si.findIndex(([id]) => known.has(id)), head = si.filter(([id], i) => !known.has(id) && at >= 0 && i < at), tail = si.filter(([id], i) => !known.has(id) && !(at >= 0 && i < at));
    data[key] = [...head, ...li, ...tail].filter(([id]) => out.has(id)).map(([id]) => out.get(id));
  }
  return { data, clash };
}
