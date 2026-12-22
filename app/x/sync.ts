// ซิงก์ข้อมูลต้นแบบกับ server: เปิดหน้าแล้วดึงของบัญชีนี้มาก่อน · แก้อะไรก็ส่งกลับไปเก็บ
const KEY = 'hoose-eco-v3', OWNER = 'eco-owner', LOCAL = ['hoose-eco-v3', 'eco-fresh', 'page:hoose-acct', 'page:shimeji', 'page:hoose-guard'];
let booted = false, timer: any = null, last = '';
const put = (data: string, beacon = false) => {
  if (data === last) return; last = data;
  const body = JSON.stringify({ data: JSON.parse(data) });
  if (beacon && navigator.sendBeacon) navigator.sendBeacon('/api/state', new Blob([body], { type: 'application/json' }));
  else fetch('/api/state', { method: 'PUT', headers: { 'content-type': 'application/json' }, body, keepalive: body.length < 60000 }).then((r) => { if (r.status === 401) location.href = '/login'; else if (!r.ok) throw 0; }).catch(() => { last = ''; clearTimeout(timer); timer = setTimeout(() => { const v = localStorage.getItem(KEY); if (v) put(v); }, 5000); });
};
export async function bootSync(userId: string) {
  if (booted) return; booted = true;
  // คนละบัญชีบนเครื่องเดียวกัน: ล้างของคนก่อนออกก่อน
  if (localStorage.getItem(OWNER) !== userId) { LOCAL.forEach((k) => localStorage.removeItem(k)); localStorage.setItem(OWNER, userId); }
  const r = await fetch('/api/state', { cache: 'no-store' }); if (r.status === 401) { location.href = '/login'; return new Promise(() => {}); }
  const s = await r.json();
  if (s.data) { const d = JSON.stringify(s.data); localStorage.setItem(KEY, d); last = d; localStorage.removeItem('eco-fresh'); }
  // บัญชีใหม่: Workspace แรกว่างเปล่า ไม่มีข้อมูลตัวอย่างและไม่มี Agents จนกว่าจะกดเพิ่มเอง
  else if (!localStorage.getItem(KEY)) localStorage.setItem('eco-fresh', ((s.name || '').trim() || 'My') + ' Workspace');
  (window as any).__ecoMe = [...String(s.name || s.email || '').trim()].slice(0, 2).join('').toUpperCase();
  // แพ็กเกจและ credits จริงจาก server
  let acct: any = {}; try { acct = JSON.parse(localStorage.getItem('page:hoose-acct') ?? '{}'); } catch {}
  localStorage.setItem('page:hoose-acct', JSON.stringify({ ...acct, plan: s.plan, used: { ...(acct.used ?? {}), [s.plan]: Math.max(0, (s.planCredits ?? 0) - (s.creditsLeft ?? 0)) }, real: true }));
  const set = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k: string, v: string) { set.call(this, k, v); if (this === localStorage && k === KEY) { clearTimeout(timer); timer = setTimeout(() => put(v), 1200); } };
  addEventListener('pagehide', () => { const v = localStorage.getItem(KEY); if (v) { clearTimeout(timer); put(v, true); } });
}
