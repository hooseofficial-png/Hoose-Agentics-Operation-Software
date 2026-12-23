// ซิงก์ข้อมูลหน้าจอกับ server ทีละ Workspace พร้อมเลขรุ่น
// ร่าง = ข้อมูลใน localStorage ที่ต่างจากรุ่นที่ server ยืนยันล่าสุด (META) · เก็บไว้เสมอจนกว่า server จะรับ แม้เน็ตหลุดหรือปิดหน้า
// มีคนแก้จากอีกที่: แก้คนละชิ้นรวมให้เอง · แก้ชิ้นเดียวกันถามผู้ใช้ ไม่ทิ้งงานเงียบ ๆ
import { toast } from './fx';
import { merge, dirty, sums, same, AUTO, type Sums, type Clash } from '@/lib/merge';
import { askClash } from './Clash';
const KEY = 'hoose-eco-v3', META = 'eco-sync', OWNER = 'eco-owner', LOCAL = [KEY, META, 'eco-fresh', 'page:hoose-acct', 'page:shimeji', 'page:hoose-guard'];
type Item = { id: string; name: string; kind?: string; shared?: boolean; owner?: string };
type Blob_ = { cur: string; list: Item[]; spaces: Record<string, any> };
type Meta = { vers: Record<string, number>; sums: Record<string, Sums>; list: Item[] };
let booted = false, timer: any = null, dirtyAt = 0, fails = 0, warned = false;
const rawSet: (k: string, v: string) => void = typeof Storage !== 'undefined' ? Storage.prototype.setItem : (() => {});
const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const write = (k: string, v: unknown) => rawSet.call(localStorage, k, JSON.stringify(v));
// หลายแท็บใช้ localStorage ชุดเดียวกัน: ให้คุยกับ server ทีละแท็บ
const lock = <T,>(f: () => Promise<T>): Promise<T> => (navigator as any).locks?.request ? (navigator as any).locks.request('eco-sync', f) : f();
const own = (d: Blob_) => d.list.filter((w) => !w.shared);
const show = (d: Blob_) => { write(KEY, d); dispatchEvent(new StorageEvent('storage', { key: KEY })); };
const stuck = new Map<string, { ver: number; data: any }>();   // รอผู้ใช้เลือก · ร่างยังอยู่ในเครื่อง ไม่ส่งและไม่ถูกทับ

// รับของจาก server เข้าร่างในเครื่อง · คืน true ถ้าหน้าจอต้องเปลี่ยน
function take(d: Blob_, m: Meta, id: string, ver: number, data: any, info?: Partial<Item>): boolean {
  const mine = d.spaces[id], done = () => { m.vers[id] = ver; m.sums[id] = sums(data); stuck.delete(id); };
  if (info && !d.list.some((w) => w.id === id)) d.list.push({ id, name: 'Workspace', ...info } as Item);
  if (mine === undefined || !dirty(mine, m.sums[id])) { done(); d.spaces[id] = data; return !same(mine, data); }
  if (same(mine, data)) { done(); return false; }
  const r = merge(mine, data, m.sums[id]); if (!r.clash.length) { done(); d.spaces[id] = r.data; return !same(mine, r.data); }
  stuck.set(id, { ver, data }); ask(id, r.clash); return false;
}
const name = (d: Blob_, id: string) => d.list.find((w) => w.id === id)?.name ?? 'Workspace';
const fresh = () => 'w' + [...crypto.getRandomValues(new Uint8Array(5))].map((x) => x.toString(16).padStart(2, '0')).join('');
// ร่างที่แยกออกมา: ไม่พา Party Code, Passcode และไฟล์ของพื้นที่เดิมไปด้วย (ลบในร่างจะได้ไม่ลบไฟล์จริงของพื้นที่เดิม) ข้อความในไฟล์ยังอยู่
const fork = (x: any) => { const cut = (l: any) => Array.isArray(l) ? l.map((y: any) => y?.file ? { ...y, file: undefined, info: 'ไฟล์อยู่ใน Workspace เดิม' } : y) : l; return { ...structuredClone(x), join: undefined, lock: null, locks: [], sources: cut(x.sources), data: cut(x.data), trash: [] }; };
let asking = Promise.resolve();
function ask(id: string, clash: Clash[]) {
  asking = asking.then(async () => {
    const d0 = read<Blob_>(KEY); if (!stuck.has(id) || !d0) return; const how = await askClash(name(d0, id), clash);
    await lock(async () => {
      const s = stuck.get(id), d = read<Blob_>(KEY), m = read<Meta>(META); if (!s || !d || !m || !d.spaces[id]) return;
      if (how === 'both') { const copy = fresh(); d.spaces[copy] = fork(d.spaces[id]); d.list.push({ id: copy, name: (name(d, id) + ' (ร่างของฉัน)').slice(0, 60), kind: 'ร่าง' }); }
      d.spaces[id] = merge(d.spaces[id], s.data, m.sums[id], how === 'mine' ? 'mine' : 'theirs').data; m.vers[id] = s.ver; m.sums[id] = sums(s.data); stuck.delete(id); write(META, m); show(d);
    });
    toast(how === 'both' ? 'เก็บร่างของคุณเป็น Workspace แยกแล้ว' : how === 'mine' ? 'ใช้ของคุณแล้ว' : 'ใช้ของล่าสุดแล้ว'); later(50);
  }).catch(() => {});
}
// Workspace ถูกลบจากอีกเครื่อง: ไม่มีงานค้างก็เอาออก · มีงานค้างเก็บเป็น Workspace ใหม่ให้
function gone(d: Blob_, m: Meta, id: string) {
  const mine = d.spaces[id]; if (mine && dirty(mine, m.sums[id])) { const copy = fresh(); d.spaces[copy] = fork(mine); d.list.push({ id: copy, name: (name(d, id) + ' (ร่างของฉัน)').slice(0, 60), kind: 'ร่าง' }); if (d.cur === id) d.cur = copy; toast('Workspace นี้ถูกลบจากเครื่องอื่น · เก็บงานที่คุณเพิ่งแก้ไว้เป็น Workspace ใหม่แล้ว'); }
  d.list = d.list.filter((w) => w.id !== id); delete d.spaces[id]; delete m.vers[id]; delete m.sums[id]; m.list = m.list.filter((w) => w.id !== id); if (!d.spaces[d.cur]) d.cur = d.list[0]?.id;
}
// รายการ Workspace: เอาของ server เป็นหลัก แล้วใส่สิ่งที่เครื่องนี้เพิ่งเพิ่มหรือเปลี่ยนชื่อ
function names(d: Blob_, m: Meta, list: Item[], ver: number) {
  const base = new Map(m.list.map((w) => [w.id, w.name])), mine = new Map(own(d).map((w) => [w.id, w])), out = list.filter((w) => mine.has(w.id) || !base.has(w.id)).map((w) => { const l = mine.get(w.id); return l && base.has(w.id) && l.name !== base.get(w.id) ? { ...w, name: l.name } : w; });
  d.list = [...out, ...own(d).filter((w) => !list.some((x) => x.id === w.id) && !base.has(w.id)), ...d.list.filter((w) => w.shared)]; m.list = list; m.vers['@'] = ver;
}
// สิ่งที่ยังไม่ถึง server
function pending(d: Blob_, m: Meta) {
  const l = own(d), was = new Map(m.list.map((w) => [w.id, w]));
  return { put: l.filter((w) => was.get(w.id)?.name !== w.name).map(({ id, name, kind }) => ({ id, name, kind })), del: m.list.filter((w) => !l.some((x) => x.id === w.id)).map((w) => ({ id: w.id, base: m.vers[w.id] ?? 1 })), cur: d.cur,
    spaces: Object.fromEntries(Object.entries(d.spaces).filter(([id, x]) => !stuck.has(id) && d.list.some((w) => w.id === id) && dirty(x, m.sums[id])).map(([id, data]) => [id, { base: m.vers[id] ?? 0, data }])) };
}
const nothing = (b: ReturnType<typeof pending>) => !b.put.length && !b.del.length && !Object.keys(b.spaces).length;
const later = (ms = 1200) => { clearTimeout(timer); timer = setTimeout(() => { push(); }, ms); };
let sentCur = '';
// ส่งร่างไปเก็บ · คืน true เมื่อ server มีครบแล้ว
export async function push(): Promise<boolean> {
  clearTimeout(timer);
  return lock(async () => {
    const d = read<Blob_>(KEY), m = read<Meta>(META); if (!d || !m) return false; const b = pending(d, m); if (nothing(b) && d.cur === sentCur) return true;
    const r = await fetch('/api/state', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).catch(() => null);
    if (r?.status === 401) { location.href = '/login'; return false; }
    if (!r?.ok) {
      const stop = r && r.status >= 400 && r.status < 500 && r.status !== 429; if (!warned) { warned = true; toast(r?.status === 413 ? 'ข้อมูลใหญ่เกินที่บันทึกได้ · ร่างยังอยู่ในเครื่องนี้' : 'ยังบันทึกขึ้นระบบไม่ได้ · เก็บร่างไว้ในเครื่องนี้แล้ว จะลองส่งใหม่ให้เอง', 'bad'); }
      later(stop ? 60_000 : Math.min(60_000, 3000 * 2 ** fails++)); return false;
    }
    const a = await r.json(); fails = 0; if (warned) { warned = false; toast('บันทึกร่างที่ค้างไว้แล้ว'); }
    // ระหว่างรอคำตอบผู้ใช้อาจพิมพ์ต่อ: จำเฉพาะสิ่งที่ส่งไปจริง ส่วนที่เพิ่มยังนับเป็นร่าง
    const n = read<Blob_>(KEY) ?? d; sentCur = d.cur; let ch = false;
    for (const [id, x] of Object.entries(b.spaces)) if (a.vers[id]) { m.vers[id] = a.vers[id]; m.sums[id] = sums(x.data); }
    const failed = new Set((a.conflicts ?? []).map((x: any) => x.id)); m.list = [...m.list.filter((w) => !b.del.some((x) => x.id === w.id && !failed.has(x.id))).map((w) => ({ ...w, ...b.put.find((x) => x.id === w.id) })), ...b.put.filter((w) => !m.list.some((x) => x.id === w.id))] as Item[]; if (a.vers['@']) m.vers['@'] = a.vers['@'];
    for (const x of b.del) if (!failed.has(x.id)) { delete m.vers[x.id]; delete m.sums[x.id]; }
    for (const x of a.conflicts ?? []) {
      if (x.gone) { gone(n, m, x.id); ch = true; }
      // สิทธิ์ดูอย่างเดียว: กลับไปเป็นของจริง · บอกเฉพาะเมื่อคนแก้เอง ไม่ใช่ค่าที่ระบบจด
      else if (x.view) { const a = sums(n.spaces[x.id] ?? {}), z = sums(x.data); if (Object.keys({ ...a, ...z }).some((k) => !AUTO.has(k) && k !== 'office' && a[k]?.k !== z[k]?.k)) toast('คุณมีสิทธิ์ดูอย่างเดียว · การแก้ไขไม่ถูกบันทึก', 'bad'); n.spaces[x.id] = x.data; m.vers[x.id] = x.ver; m.sums[x.id] = z; ch = true; }
      // ลบที่เครื่องนี้ แต่อีกเครื่องเพิ่งแก้: ไม่ลบ เอากลับมาให้ดูก่อน
      else if (b.del.some((y) => y.id === x.id)) { n.list.push(m.list.find((w) => w.id === x.id) ?? { id: x.id, name: 'Workspace' }); n.spaces[x.id] = x.data; m.vers[x.id] = x.ver; m.sums[x.id] = sums(x.data); ch = true; toast('ยังไม่ลบ Workspace นี้ เพราะเพิ่งมีการแก้จากอีกเครื่อง', 'bad'); }
      else ch = take(n, m, x.id, x.ver, x.data) || ch;
    }
    write(META, m); if (ch) show(n); const more = !nothing(pending(n, m)); if (more) later(300); return !more && !stuck.size;
  });
}
// ของใหม่จากอีกเครื่องหรือคนในทีม
async function poll() {
  if (document.hidden || Date.now() - dirtyAt < 2500) return;
  await lock(async () => {
    const m0 = read<Meta>(META); if (!m0) return; const r = await fetch('/api/shared?have=' + encodeURIComponent(JSON.stringify(m0.vers)), { cache: 'no-store' }).catch(() => null); if (!r?.ok) return; const g = await r.json(); if (!g.spaces.length && !g.gone.length && !g.list) return;
    const d = read<Blob_>(KEY), m = read<Meta>(META); if (!d || !m || Date.now() - dirtyAt < 1000) return; let ch = false; const cur = d.cur;
    if (g.list) { const was = JSON.stringify(d.list); names(d, m, g.list.items, g.list.ver); ch = was !== JSON.stringify(d.list); }
    for (const id of g.gone) if (m.vers[id]) { gone(d, m, id); ch = true; }
    let mine = false; for (const s of g.spaces) { if (stuck.has(s.id)) { stuck.set(s.id, { ver: s.ver, data: s.data }); continue; } if (take(d, m, s.id, s.ver, s.data, s.shared ? { name: s.name, kind: 'ร่วมทีม', shared: true, owner: s.owner } : undefined)) { ch = true; mine ||= s.id === cur; } }
    write(META, m); if (ch) { show(d); if (!nothing(pending(d, m))) later(300); } if (mine) toast('Workspace นี้เพิ่งถูกแก้จากที่อื่น · อัปเดตให้แล้ว');
  });
}
export async function bootSync(userId: string) {
  if (booted) return; booted = true;
  // คนละบัญชีบนเครื่องเดียวกัน: ล้างของคนก่อนออกก่อน
  if (localStorage.getItem(OWNER) !== userId) { LOCAL.forEach((k) => localStorage.removeItem(k)); localStorage.setItem(OWNER, userId); }
  const r = await fetch('/api/state', { cache: 'no-store' }); if (r.status === 401) { location.href = '/login'; return new Promise(() => {}); }
  if (!r.ok) throw new Error('โหลดข้อมูลไม่ได้ ลองใหม่อีกครั้ง'); const s = await r.json();
  await lock(async () => {
    const m = read<Meta>(META) ?? { vers: {}, sums: {}, list: [] }, old = localStorage.getItem(META) ? read<Blob_>(KEY) : null, d: Blob_ = old?.list && old.spaces ? old : { cur: '', list: [], spaces: {} };
    if (s.data) names(d, m, s.data.list, s.vers['@'] ?? 1);
    const srv: [string, number, any, Partial<Item>?][] = [...(s.data?.list ?? []).map((w: Item) => [w.id, s.vers[w.id], s.data.spaces[w.id], w]), ...(s.shared ?? []).map((x: any) => [x.id, x.ver, x.data, { name: x.name, kind: 'ร่วมทีม', shared: true, owner: x.owner }])];
    for (const id of Object.keys(m.vers)) if (id !== '@' && !srv.some((x) => x[0] === id)) gone(d, m, id);
    // เครื่องนี้ลบไปแล้วแต่ยังส่งไม่ถึง: อย่าเอากลับมา
    const cut = new Set(old ? m.list.filter((w) => m.vers[w.id] && !d.list.some((x) => x.id === w.id)).map((w) => w.id) : []);
    for (const [id, ver, data, info] of srv) if (data && !cut.has(id)) take(d, m, id, ver, data, info);
    d.list = d.list.filter((w) => d.spaces[w.id]); if (!d.spaces[d.cur]) d.cur = d.spaces[s.data?.cur] ? s.data.cur : d.list[0]?.id; if (!old && s.data?.cur && d.spaces[s.data.cur]) d.cur = s.data.cur;
    const open = sessionStorage.getItem('eco-open'); if (open) { sessionStorage.removeItem('eco-open'); if (d.spaces[open]) d.cur = open; }
    write(META, m); sentCur = s.data?.cur ?? '';
    if (d.list.length) { write(KEY, d); localStorage.removeItem('eco-fresh'); }
    // บัญชีใหม่: Workspace แรกว่างเปล่า ไม่มีข้อมูลตัวอย่างและไม่มี Agents จนกว่าจะกดเพิ่มเอง
    else { localStorage.removeItem(KEY); localStorage.setItem('eco-fresh', ((s.name || '').trim() || 'My') + "'s workspace"); }
  });
  (window as any).__ecoTrusted = s.trusted !== false; (window as any).__ecoFlush = push;
  (window as any).__ecoMe = [...String(s.name || s.email || '').trim()].slice(0, 2).join('').toUpperCase();
  // แพ็กเกจและ credits จริงจาก server
  const acct = read<any>('page:hoose-acct') ?? {};
  localStorage.setItem('page:hoose-acct', JSON.stringify({ ...acct, plan: s.plan, used: { ...(acct.used ?? {}), [s.plan]: Math.max(0, (s.planCredits ?? 0) - (s.creditsLeft ?? 0)) }, real: true }));
  Storage.prototype.setItem = function (k: string, v: string) { rawSet.call(this, k, v); if (this === localStorage && k === KEY) { dirtyAt = Date.now(); later(); } };
  // ปิดหน้า: ส่งเท่าที่ส่งได้ · ถ้าไม่ถึง ร่างยังอยู่ในเครื่องและส่งต่อเมื่อเปิดใหม่
  addEventListener('pagehide', () => { const d = read<Blob_>(KEY), m = read<Meta>(META); if (!d || !m) return; const b = pending(d, m); if (nothing(b) && d.cur === sentCur) return; clearTimeout(timer); navigator.sendBeacon?.('/api/state', new Blob([JSON.stringify(b)], { type: 'application/json' })); });
  addEventListener('online', () => { fails = 0; later(200); }); setInterval(poll, 5000); later(400);
}
// เข้าร่วมด้วย Party Code จากเมนู Workspace
export async function joinParty(code: string) {
  await push(); const r = await fetch('/api/party/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) }).catch(() => null), j = await r?.json().catch(() => ({}));
  if (!r?.ok) { toast(j?.say ?? 'เข้าร่วมไม่สำเร็จ', 'bad'); return false; }
  // จำว่าเปิด Workspace ที่เพิ่งเข้าร่วม (บันทึกตอนโหลดหน้าใหม่)
  sessionStorage.setItem('eco-open', j.id); return true;
}
