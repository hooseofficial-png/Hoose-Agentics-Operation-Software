// แปลงต้นแบบ design/prototype/*.dc.html เป็น public/proto/<ชื่อ>.json ให้แอปจริงโหลดไปแสดงผลแบบเดียวกับต้นแบบทุกจุด
// public/proto = ใครก็เปิดได้ ห้ามมีข้อมูลของ HOOSE · private/proto = หน้าเดียวกันแบบเต็ม ส่งให้เฉพาะบัญชีเจ้าของผ่าน /api/proto/<ชื่อ>
import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync, existsSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
const SRC = 'design/prototype', OUT = 'public/proto', PRIV = 'private/proto';
for (const d of [OUT, PRIV]) { rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); }
// หน้าที่เปิดได้ในแอป (ตรงกับ PAGES ใน app/[page]/page.tsx) · ส่งออกเฉพาะหน้าเหล่านี้กับชิ้นส่วนที่ใช้
const PAGES = ['Main', 'Sandbox', 'Structure', 'Data', 'Library', 'Problems', 'Jobs', 'Account', 'ApiKeys', 'Connect', 'Collection', 'ClaudeLink'];
const names = [], defs = {}, seenHook = new Set();
// จุดต่อ AI จริง: ต้นแบบสร้างร่างจากกฎทันที แล้วแอปจริงส่งให้ Claude เขียนทับ
const HOOKS = {
  Sandbox: [
    ['Store.set((v) => ({ assets: [a, ...v.assets.filter((x) => x.id !== id)] }));', 'Store.set((v) => ({ assets: [a, ...v.assets.filter((x) => x.id !== id)] })); window.__ecoReal?.make(a, its);'],
    ['this.round(a, { body, extra: [...(a.extra ?? []), t] }, t.slice(0, 40));', 'this.round(a, { body, extra: [...(a.extra ?? []), t] }, t.slice(0, 40)); window.__ecoReal?.fix(a.id, t);'],
  ],
  Data: [
    // key จาก Quasar: ตรวจกับ server แล้วเชื่อมจริง (app/x/real.ts qsCheck / qsLink)
    ["m = key ? s.nm.trim() && s.key.trim().length > 7 ?", "m = key && s.qs ? s.qs : key ? s.nm.trim() && s.key.trim().length > 7 && !/^hoose_/.test(s.key.trim()) ?"],
    ["src = key ? { type: 'API',", "src = key && s.qs ? { type: 'Quasar', src: 'Lv ' + s.qs.level, tail: s.key.trim().slice(-4) } : key ? { type: 'API',"],
    ["key: s.key, setKey: set('key'),", "key: s.key, setKey: (e) => { const k = e.target.value.trim(); this.setState({ key: e.target.value, qs: null, modMsg: '' }); if (/^hoose_\\w{43,}$/.test(k)) window.__ecoReal?.qsCheck(k).then(({ ok, b }) => { if (this.state.key.trim() !== k) return; this.setState(ok ? { qs: { ...readMod(JSON.stringify({ name: b.name, description: b.role, prompt: b.role })), tools: b.can, perms: [], bad: false, version: String(b.ver), level: b.level } } : { modMsg: b.say ?? 'key ไม่ถูกต้อง' }); }); },"],
    ["const id = installMod(m, src, s.team); this.setState({ imp: false,", "const id = installMod(m, src, s.team); if (key && s.qs) window.__ecoReal?.qsLink(id, s.key.trim()); this.setState({ qs: null, imp: false,"],
    ["tag: off ? ('ปิดเมื่อ ' + ago(offs[x.key])).replace('เมื่อ เมื่อ', 'เมื่อ') + ' · ใช้ไป ' + mind(x.key).uses + ' ครั้ง'", "tag: off ? (offs[x.key] ? ('ปิดเมื่อ ' + ago(offs[x.key])).replace('เมื่อ เมื่อ', 'เมื่อ') + ' · ใช้ไป ' + mind(x.key).uses + ' ครั้ง' : 'ยังไม่ได้เพิ่มเข้า Workspace นี้ · เปิดเพื่อเพิ่ม')"],
  ],
  Copilot: [
    ["if (!plan().make && !make) return { free: true, say: 'เรื่องนี้ต้องให้ Claude ช่วยคิด ต้นแบบนี้ยังตอบได้แค่เปิดหน้า ค้นหา และสั่งทีม' };", "if (!make) return window.__ecoReal ? { ai: true, free: true, say: 'กำลังถาม Claude…' } : { free: true, say: 'เรื่องนี้ต้องให้ Claude ช่วยคิด' };"],
    ["this.push({ me: false, text: (safe.n ? 'ปิดบังข้อมูลลับให้ ' + safe.n + ' จุดแล้ว\\n' : '') + a.say, acts: a.acts }); this.setState({ busy: false });", "this.push({ me: false, text: (safe.n ? 'ปิดบังข้อมูลลับให้ ' + safe.n + ' จุดแล้ว\\n' : '') + a.say, acts: a.acts }); this.setState({ busy: !!a.ai }); if (a.ai) window.__ecoReal.ask(safe.out, this.page, (m) => { this.push(m); this.setState({ busy: false }); });"],
  ],
};
// โค้ดร่วมที่ซ้ำอยู่ในหลายหน้า: แก้ทุกหน้าที่มี และต้องเจออย่างน้อยหนึ่งหน้า
const SHARED = [
  // ประชุมทีม: รอ Claude คิดจริง ไม่โชว์บทสนทนาที่สุ่มจากกฎ
  ["const m = Store.get().meet; if (!m || m.s !== 'go' ||", "const m = Store.get().meet; if (m?.wait) { if (Date.now() - m.t > 180000) { Store.set(() => ({ meet: null })); note('ทีมประชุมไม่จบ ลองสั่งใหม่', 'Structure', 'warn'); } else window.__ecoReal?.meet(m); return; } if (!m || m.s !== 'go' ||"],
  ["i: 0, t: Date.now(), s: 'go', rest } })); return id;", "i: 0, t: Date.now(), s: 'go', rest, ...(window.__ecoReal ? { wait: true, turns: [], req: window.__ecoReal.plan({ team: t, prompt: part || prompt, before, head: headKey(t) || own[0], agents: own.map((k) => ({ key: k, name: who(k).name, duty: who(k).th, learned: taught(k), process: procOf(k)?.name ?? '', steps: procOf(k) ? procSteps(procOf(k).id).map((x) => x.name + ': ' + x.text) : [], data: dataOf(k).map((d) => d.text || d.name) })) }) } : {}) } })); return id;"],
  // อุปกรณ์ตัวอย่างทำให้ยามเตือนว่ามีเครื่องแปลกปลอม ทั้งที่ไม่มีจริง
  [", { id: 's1', dev: 'iPhone · Safari', where: 'เชียงใหม่', at: Date.now() - 7.2e6, sample: true }", ''],
  ["dev: 'เบราว์เซอร์นี้', where: 'กรุงเทพฯ'", "dev: 'เบราว์เซอร์นี้', where: 'เครื่องนี้'"],
];
// จุดแก้แม่แบบสำหรับแอปจริง
const SAVED = 'เก็บไว้ในบัญชีของคุณ';
const TPL = {
  Main: [
    ['<button style="height:38px;padding:0 16px;border-radius:999px;border:1px solid #E1E1E6;background:#fff;font:500 13px Inter,\'Noto Sans Thai\',sans-serif;color:#18181B">+ Integration</button>', '<a href="Connect.dc.html" style="height:38px;box-sizing:border-box;padding:0 16px;border-radius:999px;border:1px solid #E1E1E6;background:#fff;font:500 13px Inter,\'Noto Sans Thai\',sans-serif;color:#18181B;display:inline-flex;align-items:center">+ Integration</a>'],
    ['<a href="#" target="_blank" style="display:flex;align-items:center;gap:10px;padding:14px;', '<a href="Connect.dc.html" style="display:flex;align-items:center;gap:10px;padding:14px;'],
  ],
  Copilot: [['โหมดกฎ รอต่อ Claude', 'ถามแล้ว Claude ตอบ']],
  Account: [['ต้นแบบ ยังไม่เก็บเงินจริง · จำนวน credits ต่อครั้งเป็นค่าที่เสนอ', 'ยังไม่เปิดรับชำระเงิน'], ['ต้นแบบนี้จำค่าไว้เท่านั้น', 'ตอนนี้จำค่าไว้เท่านั้น'], ['ต้นแบบ · จำไว้ในเบราว์เซอร์นี้', SAVED]],
  Collection: [['ต้นแบบ จำไว้ในเบราว์เซอร์นี้', 'จำไว้ในเบราว์เซอร์นี้']],
  Data: [['ต้นแบบนี้ไม่เก็บ key จำแค่ 4 ตัวท้าย และยังไม่ได้ต่อกับผู้ให้บริการจริง', 'key จาก Quasar วางแล้วใช้ได้ทันที ไม่ต้องกรอกช่องอื่น · ไม่เก็บ key'], ['placeholder="วาง key"', 'placeholder="hoose_ag_…"'], ['ต้นแบบ · ไฟล์ไม่ถูกอัปโหลด จำเฉพาะชื่อ · ข้อความจำไว้ในเบราว์เซอร์นี้', 'ไฟล์ไม่ถูกอัปโหลด จำเฉพาะชื่อ · ข้อความ' + SAVED]],
  Jobs: [['ต้นแบบ · คำถามชุดแรกเป็นตัวอย่าง · คำตอบจำไว้ในเบราว์เซอร์นี้', 'คำตอบ' + SAVED]],
  Library: [['ต้นแบบ · “ใช้จริง” แสดงใน Overview แต่ยังไม่สั่งงาน AI · จำไว้ในเบราว์เซอร์นี้', '“ใช้จริง” แสดงใน Overview แต่ยังไม่สั่งงาน AI · ' + SAVED]],
  Sandbox: [['ต้นแบบ · ผลงานเป็นโครงร่าง เนื้อหาจริงและการอ่าน PDF เริ่มเมื่อต่อ Claude', 'Claude เขียนเนื้อหา · ยังอ่าน PDF ไม่ได้']],
  Structure: [['แบบจำลอง · การประชุมและคะแนนคิดจากค่าพลัง ความเชื่อ และข้อมูลที่เทรน ยังไม่ใช่ AI จริง · จำไว้ในเบราว์เซอร์นี้', 'ทีมประชุมด้วย Claude · คะแนนพลังเป็นค่าประมาณของระบบ · ' + SAVED], ['ต้นแบบจัดด้วยกฎ ในแอปจริง Claude ออกแบบผังจากงานของคุณ', 'ตอนนี้จัดผังด้วยกฎ ยังไม่ใช้ Claude']],
  Problems: [
    ['<p style="margin:4px 0 0;color:#6F727A;font-size:14px">8 เรื่อง', '<p style="margin:4px 0 0;color:#6F727A;font-size:14px"><sc-if value="{{isHome}}">8 เรื่อง'], ['· ด่วน 2</p>', '· ด่วน 2</sc-if></p>'],
    ['<div role="group" aria-label="กรอง"', '<sc-if value="{{isHome}}"><div role="group" aria-label="กรอง"'], ['ต่ำ 3</button>\n    </div>', 'ต่ำ 3</button>\n    </div></sc-if>'],
  ],
  Top: [['>JZ<', '>{{av}}<'], ['ต้นแบบ ยังไม่ส่งอีเมลจริง', 'ยังไม่ส่งอีเมลจริง'], ['ต้นแบบ ยังไม่เก็บเงินจริง', 'ยังไม่เปิดรับชำระเงิน'], ['ตั้งค่าบัญชี</a>', 'ตั้งค่าบัญชี</a><a href="/logout" class="row8" style="min-height:44px;padding:0 12px;border-radius:12px;color:#D93036;font-weight:500;display:flex;align-items:center">ออกจากระบบ</a>']],
};
const tpl = (name, t) => { for (const [a, b] of TPL[name] ?? []) { if (!t.includes(a)) throw new Error('template hook not found in ' + name); t = t.split(a).join(b); } return t; };
// ทุกไฟล์ที่มีโค้ดร่วม: Workspace ใหม่ว่างเปล่า ไม่มี Agents ต้องกดเปิดใช้เอง (ต้องเจอครบทุกไฟล์)
const FRESH = [
  ["const isOff = (key) => !!(Store.get().off ?? {})[key];", "const isOff = (key) => { const v = Store.get(); return !!(v.off ?? {})[key] || (key !== 'janitor' && !(v.hired ?? {})[key] && BASE.some((p) => p.key === key)); };"],
  ["return { off: on ? off : { ...off, [key]: Date.now() } }; });", "return { off: on ? off : { ...off, [key]: Date.now() }, hired: { ...(v.hired ?? {}), [key]: on } }; });"],
  ["spaces: { ...v.spaces, [id]: EMPTY } };", "spaces: { ...v.spaces, [id]: { ...EMPTY, fresh: true } } };"],
  ["let v = load() ?? { ...FIRST, spaces: { hoose: fit(SEED, EMPTY, true) } };", "let v = load() ?? (localStorage.getItem('eco-fresh') ? { cur: 'home', list: [{ id: 'home', name: localStorage.getItem('eco-fresh'), kind: 'บริษัท' }], spaces: { home: { ...EMPTY, fresh: true } } } : { ...FIRST, spaces: { hoose: fit(SEED, EMPTY, true) } });"],
];
const hook = (name, js) => { if (js.includes('const inside = (el, e)')) for (const [a, b] of FRESH) { if (!js.includes(a)) throw new Error('fresh hook not found in ' + name + ': ' + a.slice(0, 50)); js = js.split(a).join(b); } for (const [a, b] of HOOKS[name] ?? []) { const n = js.split(a).length - 1; if (n < 1) throw new Error('hook not found in ' + name + ': ' + a.slice(0, 60)); js = js.split(a).join(b); } for (const [a, b] of SHARED) if (js.includes(a)) { seenHook.add(a); js = js.split(a).join(b); } return js; };
HOOKS.Top = [["wide: (Number(", "av: window.__ecoMe ?? '', wide: (Number("], [' · อุปกรณ์อื่นเป็นตัวอย่างในต้นแบบ', '']];
HOOKS.Copilot.push(['แต่ต้นแบบนี้ยังไม่ได้เชื่อมของจริง', 'แต่ยังไม่ได้เชื่อมแอปจริง']);
HOOKS.Structure = [["(next ? ' กำลังประชุม'", "(next || m.wait ? ' กำลังประชุม'"]];
for (const f of readdirSync(SRC).filter((f) => f.endsWith('.dc.html'))) {
  const s = readFileSync(`${SRC}/${f}`, 'utf8'), name = f.replace('.dc.html', '');
  const a = s.indexOf('<x-dc>'), b = s.lastIndexOf('</x-dc>'); if (a < 0 || b < 0) continue;
  let body = s.slice(a + 6, b), helmet = '';
  const h = body.match(/<helmet>([\s\S]*?)<\/helmet>/); if (h) { helmet = h[1]; body = body.replace(h[0], ''); }
  const sc = s.match(/<script type="text\/x-dc"([^>]*)>([\s\S]*?)<\/script>/);
  let defaults = {};
  const dp = sc?.[1].match(/data-props='([^']*)'/);
  if (dp) { try { for (const [k, v] of Object.entries(JSON.parse(dp[1]))) if (!k.startsWith('$') && v && 'default' in v) defaults[k] = v.default; } catch {} }
  defs[name] = { name, helmet: helmet.trim(), template: tpl(name, body.trim()), script: hook(name, sc?.[2] ?? ''), defaults };
}
for (const [a] of SHARED) if (!seenHook.has(a)) throw new Error('shared hook not found: ' + a.slice(0, 60));

// ตัดข้อมูลของ HOOSE ออกจากฉบับที่ใครก็เปิดได้
function stripHome(t) {
  const open = '<sc-if value="{{isHome}}"';
  for (let i; (i = t.indexOf(open)) >= 0;) {
    const re = /<sc-if\b|<\/sc-if>/g; re.lastIndex = i; let depth = 0, end = -1, m;
    while ((m = re.exec(t))) { depth += m[0] === '</sc-if>' ? -1 : 1; if (!depth) { end = re.lastIndex; break; } }
    if (end < 0) throw new Error('unclosed isHome block'); t = t.slice(0, i) + t.slice(end);
  }
  return t;
}
const PUBLIC = {
  Main: [[/const REPORT = \[.*\];/, 'const REPORT = [];']],
  Toast: [["text: 'Contabo', num: '$8.60', unit: 'ค้างจ่าย'", "text: 'บิล', num: '1', unit: 'ค้างจ่าย'"]],
};
const SECRET = /15704491|Ching|\$8\.60|\$19\.60|HooseAgenticAssistance|REF-0002|Jirapat/;
const used = new Set(), walk = (n) => { if (used.has(n) || !defs[n]) return; used.add(n); for (const m of defs[n].template.matchAll(/<(?:dc|x)-import[^>]*\sname="([^"]+)"/g)) walk(m[1]); };
PAGES.forEach(walk);
const sum = createHash('sha256');
for (const name of used) {
  const full = JSON.stringify(defs[name]); let script = defs[name].script;
  for (const [a, b] of PUBLIC[name] ?? []) { const n = script.replace(a, () => b); if (n === script) throw new Error('public hook not found in ' + name); script = n; }
  const pub = JSON.stringify({ ...defs[name], template: stripHome(defs[name].template), script });
  if (SECRET.test(pub)) throw new Error('ข้อมูลของเจ้าของหลุดในไฟล์สาธารณะ: ' + name);
  writeFileSync(`${OUT}/${name}.json`, pub); sum.update(name + full + pub);
  if (pub !== full) writeFileSync(`${PRIV}/${name}.json`, full);
  names.push(name);
}
if (existsSync(`${SRC}/mascot.css`)) copyFileSync(`${SRC}/mascot.css`, `${OUT}/mascot.css`);
// v = รุ่นของไฟล์ ใช้ต่อท้าย URL เพื่อไม่ให้เบราว์เซอร์ใช้ไฟล์เก่าหลัง deploy
writeFileSync(`${OUT}/index.json`, JSON.stringify({ v: sum.digest('hex').slice(0, 12), names: names.sort(), owner: readdirSync(PRIV).map((f) => f.replace('.json', '')) }));
console.log('proto:', names.length, 'components');
