// แปลงต้นแบบ design/prototype/*.dc.html เป็น public/proto/<ชื่อ>.json ให้แอปจริงโหลดไปแสดงผลแบบเดียวกับต้นแบบทุกจุด
import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
const SRC = 'design/prototype', OUT = 'public/proto';
mkdirSync(OUT, { recursive: true });
const names = [];
// จุดต่อ AI จริง: ต้นแบบสร้างร่างจากกฎทันที แล้วแอปจริงส่งให้ Claude เขียนทับ
const HOOKS = {
  Sandbox: [
    ['Store.set((v) => ({ assets: [a, ...v.assets.filter((x) => x.id !== id)] }));', 'Store.set((v) => ({ assets: [a, ...v.assets.filter((x) => x.id !== id)] })); window.__ecoReal?.make(a, its);'],
    ['this.round(a, { body, extra: [...(a.extra ?? []), t] }, t.slice(0, 40));', 'this.round(a, { body, extra: [...(a.extra ?? []), t] }, t.slice(0, 40)); window.__ecoReal?.fix(a.id, t);'],
  ],
  Data: [
    ["tag: off ? ('ปิดเมื่อ ' + ago(offs[x.key])).replace('เมื่อ เมื่อ', 'เมื่อ') + ' · ใช้ไป ' + mind(x.key).uses + ' ครั้ง'", "tag: off ? (offs[x.key] ? ('ปิดเมื่อ ' + ago(offs[x.key])).replace('เมื่อ เมื่อ', 'เมื่อ') + ' · ใช้ไป ' + mind(x.key).uses + ' ครั้ง' : 'ยังไม่ได้เพิ่มเข้า Workspace นี้ · เปิดเพื่อเพิ่ม')"],
  ],
  Copilot: [
    ["if (!plan().make && !make) return { free: true, say: 'เรื่องนี้ต้องให้ Claude ช่วยคิด ต้นแบบนี้ยังตอบได้แค่เปิดหน้า ค้นหา และสั่งทีม' };", "if (!make) return window.__ecoReal ? { ai: true, free: true, say: 'กำลังถาม Claude…' } : { free: true, say: 'เรื่องนี้ต้องให้ Claude ช่วยคิด' };"],
    ["this.push({ me: false, text: (safe.n ? 'ปิดบังข้อมูลลับให้ ' + safe.n + ' จุดแล้ว\\n' : '') + a.say, acts: a.acts }); this.setState({ busy: false });", "this.push({ me: false, text: (safe.n ? 'ปิดบังข้อมูลลับให้ ' + safe.n + ' จุดแล้ว\\n' : '') + a.say, acts: a.acts }); this.setState({ busy: !!a.ai }); if (a.ai) window.__ecoReal.ask(safe.out, this.page, (m) => { this.push(m); this.setState({ busy: false }); });"],
  ],
};
// จุดแก้แม่แบบสำหรับแอปจริง
const TPL = {
  Main: [
    ['<button style="height:38px;padding:0 16px;border-radius:999px;border:1px solid #E1E1E6;background:#fff;font:500 13px Inter,\'Noto Sans Thai\',sans-serif;color:#18181B">+ Integration</button>', '<a href="Connect.dc.html" style="height:38px;box-sizing:border-box;padding:0 16px;border-radius:999px;border:1px solid #E1E1E6;background:#fff;font:500 13px Inter,\'Noto Sans Thai\',sans-serif;color:#18181B;display:inline-flex;align-items:center">+ Integration</a>'],
    ['<a href="#" target="_blank" style="display:flex;align-items:center;gap:10px;padding:14px;', '<a href="Connect.dc.html" style="display:flex;align-items:center;gap:10px;padding:14px;'],
  ],
  Top: [['ตั้งค่าบัญชี</a>', 'ตั้งค่าบัญชี</a><a href="/logout" class="row8" style="min-height:44px;padding:0 12px;border-radius:12px;color:#D93036;font-weight:500;display:flex;align-items:center">ออกจากระบบ</a>']],
};
const tpl = (name, t) => { for (const [a, b] of TPL[name] ?? []) { if (!t.includes(a)) throw new Error('template hook not found in ' + name); t = t.split(a).join(b); } return t; };
// ทุกไฟล์ที่มีโค้ดร่วม: Workspace ใหม่ว่างเปล่า ไม่มี Agents ต้องกดเปิดใช้เอง
const SHARED = [
  ["const isOff = (key) => !!(Store.get().off ?? {})[key];", "const isOff = (key) => { const v = Store.get(); return !!(v.off ?? {})[key] || (!!v.fresh && key !== 'janitor' && !(v.hired ?? {})[key] && BASE.some((p) => p.key === key)); };"],
  ["return { off: on ? off : { ...off, [key]: Date.now() } }; });", "return { off: on ? off : { ...off, [key]: Date.now() }, ...(v.fresh ? { hired: { ...(v.hired ?? {}), [key]: on } } : {}) }; });"],
  ["spaces: { ...v.spaces, [id]: EMPTY } };", "spaces: { ...v.spaces, [id]: { ...EMPTY, fresh: true } } };"],
  ["let v = load() ?? { ...FIRST, spaces: { hoose: fit(SEED, EMPTY, true) } };", "let v = load() ?? (localStorage.getItem('eco-fresh') ? { cur: 'home', list: [{ id: 'home', name: localStorage.getItem('eco-fresh'), kind: 'บริษัท' }], spaces: { home: { ...EMPTY, fresh: true } } } : { ...FIRST, spaces: { hoose: fit(SEED, EMPTY, true) } });"],
];
const hook = (name, js) => {
  if (js.includes('const inside = (el, e)')) for (const [a, b] of SHARED) { if (!js.includes(a)) throw new Error('shared hook not found in ' + name + ': ' + a.slice(0, 50)); js = js.split(a).join(b); } for (const [a, b] of HOOKS[name] ?? []) { const n = js.split(a).length - 1; if (n < 1) throw new Error('hook not found in ' + name + ': ' + a.slice(0, 60)); js = js.split(a).join(b); } return js; };
for (const f of readdirSync(SRC).filter((f) => f.endsWith('.dc.html'))) {
  const s = readFileSync(`${SRC}/${f}`, 'utf8'), name = f.replace('.dc.html', '');
  const a = s.indexOf('<x-dc>'), b = s.lastIndexOf('</x-dc>'); if (a < 0 || b < 0) continue;
  let body = s.slice(a + 6, b), helmet = '';
  const h = body.match(/<helmet>([\s\S]*?)<\/helmet>/); if (h) { helmet = h[1]; body = body.replace(h[0], ''); }
  const sc = s.match(/<script type="text\/x-dc"([^>]*)>([\s\S]*?)<\/script>/);
  let defaults = {};
  const dp = sc?.[1].match(/data-props='([^']*)'/);
  if (dp) { try { for (const [k, v] of Object.entries(JSON.parse(dp[1]))) if (!k.startsWith('$') && v && 'default' in v) defaults[k] = v.default; } catch {} }
  writeFileSync(`${OUT}/${name}.json`, JSON.stringify({ name, helmet: helmet.trim(), template: tpl(name, body.trim()), script: hook(name, sc?.[2] ?? ''), defaults }));
  names.push(name);
}
if (existsSync(`${SRC}/mascot.css`)) copyFileSync(`${SRC}/mascot.css`, `${OUT}/mascot.css`);
writeFileSync(`${OUT}/index.json`, JSON.stringify(names.sort()));
console.log('proto:', names.length, 'components');
