// ซิงก์ข้อมูลต้นแบบกับ server: เปิดหน้าแล้วดึงของบัญชีนี้มาก่อน · แก้อะไรก็ส่งกลับไปเก็บ
// Workspace ร่วม (Party Code): รวมเข้ามาในรายการ Workspace และเช็กของใหม่จากคนในทีมทุก 5 วินาที
import { toast } from './fx';
const KEY = 'hoose-eco-v3', OWNER = 'eco-owner', LOCAL = ['hoose-eco-v3', 'eco-fresh', 'page:hoose-acct', 'page:shimeji', 'page:hoose-guard'];
let booted = false, timer: any = null, last = '', vers: Record<string, number> = {}, dirtyAt = 0;
const rawSet: (k: string, v: string) => void = typeof Storage !== 'undefined' ? Storage.prototype.setItem : (() => {});
const put = (data: string, beacon = false) => {
  if (data === last) return; last = data;
  const body = JSON.stringify({ data: JSON.parse(data), vers });
  if (beacon && navigator.sendBeacon) navigator.sendBeacon('/api/state', new Blob([body], { type: 'application/json' }));
  else fetch('/api/state', { method: 'PUT', headers: { 'content-type': 'application/json' }, body, keepalive: body.length < 60000 }).then((r) => { if (r.status === 401) location.href = '/login'; else if (!r.ok) throw 0; }).catch(() => { last = ''; clearTimeout(timer); timer = setTimeout(() => { const v = localStorage.getItem(KEY); if (v) put(v); }, 5000); });
};
const mergeShared = (d: any, shared: any[]) => {
  d.list = (d.list ?? []).filter((w: any) => !w.shared); d.spaces = d.spaces ?? {};
  for (const s of shared) { d.list.push({ id: s.id, name: s.name, kind: 'ร่วมทีม', shared: true, owner: s.owner }); d.spaces[s.id] = s.data; vers[s.id] = s.ver; }
  if (!d.spaces[d.cur]) d.cur = d.list[0]?.id;
  return d;
};
// ของใหม่จากคนในทีม: เขียนทับ Workspace นั้นในเครื่อง แล้วให้หน้าจอโหลดใหม่ทันที
async function poll() {
  if (document.hidden || Date.now() - dirtyAt < 2500) return;
  const r = await fetch('/api/shared?have=' + encodeURIComponent(JSON.stringify(vers)), { cache: 'no-store' }).catch(() => null); if (!r?.ok) return;
  const got: any[] = await r.json(); if (!got.length || Date.now() - dirtyAt < 2500) return;
  let d: any; try { d = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch {} if (!d) return;
  let changed = false;
  for (const s of got) { vers[s.id] = s.ver; if (JSON.stringify(d.spaces?.[s.id]) === JSON.stringify(s.data)) continue; d.spaces = { ...d.spaces, [s.id]: s.data }; if (!s.own && !d.list.some((w: any) => w.id === s.id)) d.list.push({ id: s.id, name: s.name, kind: 'ร่วมทีม', shared: true }); changed = true; }
  if (!changed) return; const txt = JSON.stringify(d); last = txt; rawSet.call(localStorage, KEY, txt); dispatchEvent(new StorageEvent('storage', { key: KEY }));
  if (got.some((s) => s.id === d.cur)) toast('มีคนในทีมเพิ่งแก้ Workspace นี้ · อัปเดตให้แล้ว');
}
export async function bootSync(userId: string) {
  if (booted) return; booted = true;
  // คนละบัญชีบนเครื่องเดียวกัน: ล้างของคนก่อนออกก่อน
  if (localStorage.getItem(OWNER) !== userId) { LOCAL.forEach((k) => localStorage.removeItem(k)); localStorage.setItem(OWNER, userId); }
  const r = await fetch('/api/state', { cache: 'no-store' }); if (r.status === 401) { location.href = '/login'; return new Promise(() => {}); }
  const s = await r.json();
  for (const h of s.vers ?? []) vers[h.id] = h.ver;
  if (s.data || s.shared?.length) { const d = JSON.stringify(mergeShared(s.data ?? { cur: '', list: [], spaces: {} }, s.shared ?? [])); localStorage.setItem(KEY, d); last = d; localStorage.removeItem('eco-fresh'); }
  // บัญชีใหม่: Workspace แรกว่างเปล่า ไม่มีข้อมูลตัวอย่างและไม่มี Agents จนกว่าจะกดเพิ่มเอง
  else if (!localStorage.getItem(KEY)) localStorage.setItem('eco-fresh', ((s.name || '').trim() || 'My') + ' Workspace');
  (window as any).__ecoTrusted = s.trusted !== false;
  (window as any).__ecoMe = [...String(s.name || s.email || '').trim()].slice(0, 2).join('').toUpperCase();
  // แพ็กเกจและ credits จริงจาก server
  let acct: any = {}; try { acct = JSON.parse(localStorage.getItem('page:hoose-acct') ?? '{}'); } catch {}
  localStorage.setItem('page:hoose-acct', JSON.stringify({ ...acct, plan: s.plan, used: { ...(acct.used ?? {}), [s.plan]: Math.max(0, (s.planCredits ?? 0) - (s.creditsLeft ?? 0)) }, real: true }));
  Storage.prototype.setItem = function (k: string, v: string) { rawSet.call(this, k, v); if (this === localStorage && k === KEY) { dirtyAt = Date.now(); clearTimeout(timer); timer = setTimeout(() => put(v), 1200); } };
  addEventListener('pagehide', () => { const v = localStorage.getItem(KEY); if (v) { clearTimeout(timer); put(v, true); } });
  setInterval(poll, 5000);
}
// เข้าร่วมด้วย Party Code จากเมนู Workspace
export async function joinParty(code: string) {
  clearTimeout(timer);
  const r = await fetch('/api/party/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) }).catch(() => null), j = await r?.json().catch(() => ({}));
  if (!r?.ok) { toast(j?.error ?? 'เข้าร่วมไม่สำเร็จ', 'bad'); return false; }
  // จำว่าเปิด Workspace ที่เพิ่งเข้าร่วม (บันทึกตอนโหลดหน้าใหม่)
  let d: any = {}; try { d = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch {} d.cur = j.id; rawSet.call(localStorage, KEY, JSON.stringify(d));
  return true;
}
