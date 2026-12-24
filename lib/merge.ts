// รวม Workspace ที่ถูกแก้จากสองที่: เทียบกับรุ่นที่ทั้งสองฝั่งเคยเห็นตรงกัน (base)
// แก้คนละชิ้นรวมให้เอง · แก้ชิ้นเดียวกันไม่ตรงกัน = clash ให้คนตัดสิน · ไม่มีการทิ้งงานเงียบ ๆ
export type Sum = { k: string; m?: Record<string, string>; d?: Record<string, Record<string, string>> };   // k = ลายนิ้วมือทั้งก้อน · m = รายชิ้น · d = รายชิ้นที่ซ้อนอีกชั้น (กล่องและเส้นของโครงสร้าง)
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
// ผังโครงสร้างเป็นก้อนเดียวที่มีกล่องและเส้นอยู่ข้างใน ต้องจำทีละกล่อง ไม่งั้นเพิ่มคนละกล่องก็นับว่าชน
const NEST = new Set(['org']), marks = (x: any) => Object.fromEntries((items(x) ?? []).map(([i, v]) => [i, hash(canon(v))]));
const deep = (x: any): Pick<Sum, 'd'> => isObj(x) ? { d: Object.fromEntries(Object.entries(x).filter(([, v]) => Array.isArray(v) && items(v)).map(([f, v]) => [f, marks(v)])) } : {};
export const sums = (s: Obj): Sums => Object.fromEntries(Object.entries(s ?? {}).filter(([, v]) => v !== undefined).map(([k, v]) => [k, { ...sum(v), ...(NEST.has(k) ? deep(v) : {}) }]));
const empty = (x: any) => x == null || x === '' || x === 0 || x === false || (typeof x === 'object' && !Object.keys(x).length);
// ค่าที่ระบบจดเอง ไม่ใช่งานของคน: ชนกันแล้วใช้ของเครื่องนี้ ไม่ต้องถาม
export const AUTO = new Set(['notes', 'members', 'jan', 'mind', 'rank', 'care', 'swept', 'desk', 'sfold', 'go', 'real', 'fresh', 'sessions', 'joined', 'office.cur', 'office.known', 'dash']);
export const dirty = (local: Obj, base?: Sums) => { if (!base) return true; const now = sums(local); return Object.keys({ ...now, ...base }).some((k) => now[k]?.k !== base[k]?.k && !(base[k] === undefined && empty(local[k]))); };

// รวมทีละชิ้น: ฝั่งเดียวที่ต่างจากรุ่นเดิมชนะ · ต่างทั้งคู่ให้ both ตัดสิน
function blend(li: [string, any][], si: [string, any][], B: Record<string, string>, both: (id: string, l: any, s: any) => any, list: boolean): any {
  const lm = new Map(li), sm = new Map(si), L = new Map(li.map(([i, v]) => [i, hash(canon(v))])), S = new Map(si.map(([i, v]) => [i, hash(canon(v))])), out = new Map<string, any>();
  for (const id of new Set([...lm.keys(), ...sm.keys()])) {
    const lh = L.get(id), sh = S.get(id), bh = B[id], v = lh === sh || lh === bh ? sm.get(id) : sh === bh ? lm.get(id) : both(id, lm.get(id), sm.get(id));
    if (v !== undefined) out.set(id, v);
  }
  if (!list) return Object.fromEntries(out);
  // ลำดับตามเครื่องนี้ · ของใหม่จากอีกฝั่งอยู่หัวหรือท้ายเหมือนที่ฝั่งนั้นวาง
  const known = new Set(lm.keys()), at = si.findIndex(([id]) => known.has(id)), head = si.filter(([id], i) => !known.has(id) && at >= 0 && i < at), tail = si.filter(([id], i) => !known.has(id) && !(at >= 0 && i < at));
  return [...head, ...li, ...tail].filter(([id]) => out.has(id)).map(([id]) => out.get(id));
}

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
    data[key] = blend(li, si, b?.m ?? {}, (id, lv, sv) => {
      const lf = items(lv), sf = items(sv), at = b?.d?.[id];
      // b ไม่มี d = รุ่นที่จดไว้ก่อนแยกรายกล่อง: บอกไม่ได้ว่ากล่องที่หายถูกลบหรือเพิ่งเพิ่ม จึงถามคนเหมือนเดิม
      if (NEST.has(key) && Array.isArray(lv) && Array.isArray(sv) && lf && sf && (at || !b)) return blend(lf, sf, at ?? {}, (n, x, y) => pick(key, x, y, n), true);
      return pick(key, lv, sv, id);
    }, Array.isArray(l));
    // กล่องที่อีกฝั่งลบไปแล้ว: เส้นที่ชี้ไปหาไม่มีปลายทาง
    if (key === 'org' && Array.isArray(data.org?.nodes) && Array.isArray(data.org.links)) { const ids = new Set(data.org.nodes.map((n: any) => n?.id)); data.org.links = data.org.links.filter((x: any) => !x?.a || !x?.b || (ids.has(x.a) && ids.has(x.b))); }
  }
  return { data, clash };
}
