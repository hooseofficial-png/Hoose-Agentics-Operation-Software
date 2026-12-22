/* Agentics engine: วาดตัวละคร, ฟังก์ชันของ Mod และตัวค้นความรู้
   ใช้ตัวเดียวกันทั้งใน Labs และในไฟล์ที่ export (ผ่าน AgenticsFactory.toString()) จึงต้องไม่อ้างอะไรนอกฟังก์ชันนี้ */
function AgenticsFactory() {
  const FACES = { angry: 'โกรธ', shout: 'ตะโกน', shock: 'ตกใจ', sleep: 'หลับ', smile: 'ยิ้ม', wink: 'ขยิบตา', doubt: 'สงสัย', sad: 'เศร้า', cool: 'แว่นดำ', grit: 'กัดฟัน' };
  const POSES = { idle: 'ยืน', walk: 'เดิน', run: 'วิ่ง', jump: 'กระโดด', look: 'มองซ้ายขวา', scan: 'ส่องแว่นขยาย', alert: 'ยกแขนเตือน', lock: 'ไขกุญแจ', write: 'จดบันทึก', sit: 'นั่ง', sleep: 'หลับ', cheer: 'ดีใจ' };
  const INK = '#1d1830', W = 34, H = 36;
  const shade = (h, k) => '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');

  /* ไอคอนหน้า agent แบบแบน 24×24 ช่อง: พื้นเต็มสี ตาเหลี่ยมใหญ่ ปากใหญ่ */
  function tile(ctx, look, face = 'smile') {
    const b = look.body, tr = look.trim, K = '#000000', E = '#ffffff';
    const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }, box = (x, y, w, h, c) => { R(x, y, w, h, K); R(x + 1, y + 1, w - 2, h - 2, c); };
    const lum = [1, 3, 5].reduce((s, i, n) => s + parseInt(b.slice(i, i + 2), 16) * [.3, .59, .11][n], 0), L = b !== '#0000ff' && lum < 45 ? E : K;
    ctx.clearRect(0, 0, 24, 24); R(0, 0, 24, 24, b);
    if (look.extra === 'beard') { R(3, 12, 18, 12, '#ece7dc'); R(3, 9, 2, 4, '#ece7dc'); R(19, 9, 2, 4, '#ece7dc'); R(7, 13, 10, 1, '#cfc8b8'); }
    const eye = (x, y = 8, h = 4) => { R(x, y, 4, h, E); R(x + 1, y + Math.max(0, h - 3), 2, Math.min(2, h), K); }, shut = x => R(x, 10, 4, 1, L), brow = (x, inn) => { R(x, inn ? 7 : 8, 2, 1, K); R(x + 2, inn ? 8 : 7, 2, 1, K); };
    if (face === 'cool') { R(4, 8, 16, 1, K); R(5, 9, 6, 3, K); R(13, 9, 6, 3, K); R(6, 9, 2, 1, E); R(14, 9, 2, 1, E); }
    else if (face === 'sleep') { shut(6); shut(14); }
    else if (face === 'wink') { eye(6); shut(14); }
    else if (face === 'shock') { R(5, 7, 5, 6, E); R(14, 7, 5, 6, E); R(7, 9, 1, 2, K); R(16, 9, 1, 2, K); }
    else if (face === 'doubt') { eye(6); eye(14, 9, 3); R(14, 8, 4, 1, K); }
    else { eye(6); eye(14); if (['angry', 'shout', 'grit'].includes(face)) { brow(6, 1); brow(14, 0); } if (face === 'sad') { brow(6, 0); brow(14, 1); R(6, 13, 2, 3, '#8fd8ff'); } }
    if (face === 'smile' || face === 'wink') { R(6, 14, 12, 2, L); R(7, 16, 10, 1, L); R(9, 17, 6, 2, L); }
    if (face === 'cool') { R(8, 16, 9, 2, L); }
    if (face === 'angry') { R(8, 15, 8, 2, L); R(6, 17, 2, 2, L); R(16, 17, 2, 2, L); }
    if (face === 'sad') { R(9, 16, 6, 1, L); R(8, 17, 1, 2, L); R(15, 17, 1, 2, L); }
    if (face === 'shout') { R(7, 14, 10, 7, K); R(8, 14, 8, 1, E); R(9, 18, 6, 2, '#ff8ba0'); }
    if (face === 'shock') R(10, 15, 4, 5, K);
    if (face === 'grit') { R(6, 14, 12, 5, K); [7, 10, 13].forEach(x => { R(x, 15, 2, 1, E); R(x, 17, 2, 1, E); }); R(16, 15, 1, 1, E); R(16, 17, 1, 1, E); }
    if (face === 'doubt') R(9, 16, 7, 1, L);
    if (face === 'sleep') R(10, 15, 4, 2, L);
    if (look.extra === 'glasses') { [5, 13].forEach(x => { R(x, 7, 6, 1, K); R(x, 12, 6, 1, K); R(x, 7, 1, 6, K); R(x + 5, 7, 1, 6, K); }); R(11, 9, 2, 1, K); }
    const h = look.hat;
    if (h === 'beret') { R(6, 0, 13, 1, K); R(4, 1, 17, 4, K); R(3, 3, 5, 3, K); R(6, 1, 13, 3, tr); R(4, 3, 4, 2, tr); R(6, 5, 13, 1, K); }
    if (h === 'cap') { R(10, 0, 5, 1, K); R(9, 1, 8, 1, K); R(8, 2, 10, 4, K); R(10, 1, 6, 1, tr); R(9, 2, 8, 3, tr); R(12, 1, 1, 4, K); R(15, 2, 1, 3, K); R(6, 5, 9, 1, K); R(5, 6, 10, 1, K); R(7, 6, 7, 1, tr); R(5, 7, 4, 1, K); }
    if (h === 'guard') { box(4, 0, 16, 5, tr); R(5, 5, 14, 1, K); box(10, 1, 4, 4, E); R(11, 2, 2, 2, '#ffc800'); }
    if (h === 'beanie') { R(10, 0, 4, 2, K); R(11, 0, 2, 1, E); box(6, 1, 12, 5, tr); box(5, 4, 14, 3, tr); }
    if (h === 'antenna') { R(11, 3, 2, 3, K); box(10, 0, 4, 4, '#f52232'); }
    if (h === 'crown') { [6, 11, 16].forEach(x => box(x, 0, 3, 4, '#ffc800')); box(6, 2, 13, 4, '#ffc800'); R(12, 3, 1, 2, '#f52232'); }
    if (h === 'headset') { R(3, 3, 18, 2, K); R(2, 5, 2, 3, K); R(20, 5, 2, 3, K); box(1, 8, 4, 6, tr); box(19, 8, 4, 6, tr); }
  }

  /* look = {body, suit, trim, hat, outfit, tool} · วาดบนตาราง 34×36 ช่อง */
  function draw(ctx, look, o) {
    let { pose = 'idle', face = 'smile', t = 0, headOnly = false } = o || {};
    const b = look.body, bd = shade(b, .78), s = look.suit, sd = shade(s, .75), tr = look.trim, trd = shade(tr, .7);
    let oy = 0, hx = 0, hy = 0, st = Math.floor(t / 2) % 2;
    if (pose === 'jump') oy = -[0, 2, 4, 4, 2, 0][t % 6];
    if (pose === 'cheer') oy = -(t % 4 < 2 ? 2 : 0);
    if (pose === 'walk' || pose === 'run') oy = -st;
    if (pose === 'sit' || pose === 'sleep') oy = 3;
    if (pose === 'idle' || pose === 'write') hy = t % 16 < 8 ? 0 : 1;
    if (pose === 'look') hx = [-2, -2, -2, 0, 2, 2, 2, 0][Math.floor(t / 2) % 8];
    if (pose === 'sleep') { hy = 1 + (t % 20 < 10 ? 0 : 1); face = 'sleep'; }
    ctx.clearRect(0, 0, W, H);
    const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y + oy, w, h); };
    if (!headOnly) {
      ctx.fillStyle = 'rgba(29,24,48,.22)'; ctx.fillRect(9, 34, 16, 2);
      // ขา
      const leg = (x, up, fw) => { R(x + (fw || 0), 28 - up, 4, 4, sd); R(x + (fw || 0), 32 - up, 5, 2, INK); };
      if (pose === 'sit' || pose === 'sleep') { R(10, 27, 14, 3, sd); R(9, 28, 5, 3, INK); R(20, 28, 5, 3, INK); }
      else if (pose === 'walk') { leg(11, st ? 1 : 0, st ? 2 : -1); leg(18, st ? 0 : 1, st ? -1 : 2); }
      else if (pose === 'run') { leg(11, st ? 2 : 0, st ? 4 : -3); leg(18, st ? 0 : 2, st ? -3 : 4); }
      else { leg(11, 0); leg(18, 0); }
      // ลำตัว
      R(10, 20, 14, 9, s); R(21, 20, 3, 9, sd);
      if (look.outfit === 'tie') { R(14, 20, 6, 2, '#ffffff'); R(16, 20, 2, 7, tr); R(15, 24, 4, 2, tr); }
      if (look.outfit === 'apron') { R(12, 21, 10, 8, '#ffffff'); R(14, 24, 6, 3, tr); }
      if (look.outfit === 'badge') { R(19, 22, 3, 3, '#ffc800'); R(20, 23, 1, 1, '#ffffff'); R(10, 27, 14, 1, trd); }
      if (look.outfit === 'coat') { R(16, 20, 2, 9, '#ffffff'); R(11, 25, 3, 2, tr); R(20, 25, 3, 2, tr); }
      // แขน
      const armD = (x, y, h) => { R(x, y, 3, h, s); R(x, y + h, 3, 2, b); };
      const armU = (x, y) => { R(x, y, 3, 6, s); R(x, y - 2, 3, 2, b); };
      const armF = (y) => { R(22, y, 5, 3, s); R(27, y, 2, 3, b); };
      const act = ['scan', 'lock', 'write'].includes(pose);
      if (pose === 'alert' || (pose === 'cheer')) { const k = t % 4 < 2 ? 0 : 1; armU(7, 15 + k); armU(24, 16 - k); }
      else if (act) { armD(7, 21, 4); armF(22); }
      else if (pose === 'walk' || pose === 'run') { armD(st ? 6 : 8, 21, 4); armD(st ? 23 : 25, 21, 4); }
      else { armD(7, 21, 4); armD(24, 21, 4); }
      // ของในมือ
      const tool = pose === 'scan' ? 'lens' : pose === 'lock' ? 'key' : pose === 'write' ? 'board' : look.tool;
      const tx = act ? 28 : 26, ty = act ? 18 + (t % 4 < 2 ? 0 : 1) : 20;
      if (pose !== 'alert' && pose !== 'cheer' && pose !== 'sleep') {
        if (tool === 'lens') { R(tx, ty, 5, 5, INK); R(tx + 1, ty + 1, 3, 3, '#bff3ff'); R(tx + 1, ty + 5, 2, 3, '#965b36'); }
        if (tool === 'key') { R(tx, ty, 4, 4, '#ffc800'); R(tx + 1, ty + 1, 2, 2, INK); R(tx + 1, ty + 4, 2, 5, '#ffc800'); R(tx + 3, ty + 6, 1, 1, '#ffc800'); R(tx + 3, ty + 8, 1, 1, '#ffc800'); }
        if (tool === 'board') { R(tx - 1, ty, 6, 8, '#965b36'); R(tx, ty + 1, 4, 6, '#ffffff'); R(tx + 1, ty + 2, 2, 1, INK); R(tx + 1, ty + 4, 2, 1, INK); }
        if (tool === 'broom') { R(tx + 1, 11, 1, 16, '#965b36'); R(tx - 1, 27, 5, 5, '#ffc800'); R(tx - 1, 27, 5, 1, trd); }
        if (tool === 'wand') { R(tx + 1, 17, 1, 9, INK); R(tx, 14, 3, 3, '#ffc800'); R(tx + 1, 13, 1, 5, '#ffc800'); }
      }
    }
    // หัว
    const X = 8 + hx, Y = 7 + hy;
    R(X, Y, 18, 13, b); R(X, Y + 12, 18, 1, bd);
    const light = parseInt(b.slice(1, 3), 16) * .3 + parseInt(b.slice(3, 5), 16) * .59 + parseInt(b.slice(5, 7), 16) * .11;
    const E = '#ffffff', P = INK, L = light < 60 ? '#ffffff' : INK;
    if (look.extra === 'beard') { R(X, Y + 8, 18, 6, '#ece7dc'); R(X + 3, Y + 14, 12, 3, '#ece7dc'); R(X + 6, Y + 17, 6, 1, '#cfc8b8'); R(X, Y + 5, 2, 3, '#ece7dc'); R(X + 16, Y + 5, 2, 3, '#ece7dc'); }
    const eye = (x, h) => { R(x, Y + 5, 4, h, E); R(x + 1 + (hx > 0 ? 1 : 0), Y + 5 + Math.max(0, h - 3), 2, Math.min(h, 2), P); };
    const e1 = X + 3, e2 = X + 10, m = X + 5, blink = t % 40 > 37;
    const shut = x => R(x, Y + 7, 4, 1, L);
    const browIn = () => { R(e1, Y + 3, 2, 1, L); R(e1 + 2, Y + 4, 2, 1, L); R(e2 + 2, Y + 3, 2, 1, L); R(e2, Y + 4, 2, 1, L); };
    const browOut = () => { R(e1 + 2, Y + 3, 2, 1, L); R(e1, Y + 4, 2, 1, L); R(e2, Y + 3, 2, 1, L); R(e2 + 2, Y + 4, 2, 1, L); };
    if (face === 'cool') { R(X + 1, Y + 4, 15, 1, INK); R(e1 - 1, Y + 5, 6, 3, INK); R(e2 - 1, Y + 5, 6, 3, INK); R(e1, Y + 5, 2, 1, '#8fd8ff'); R(e2, Y + 5, 2, 1, '#8fd8ff'); R(m + 1, Y + 10, 5, 1, L); }
    else if (face === 'sleep') { shut(e1); shut(e2); R(m + 2, Y + 10, 2, 1, L); }
    else {
      if (face === 'wink') { eye(e1, 3); shut(e2); }
      else if (face === 'shock') { R(e1, Y + 3, 4, 5, E); R(e2, Y + 3, 4, 5, E); R(e1 + 1, Y + 5, 1, 1, P); R(e2 + 1, Y + 5, 1, 1, P); }
      else if (blink) { shut(e1); shut(e2); }
      else if (face === 'doubt') { eye(e1, 3); eye(e2, 2); }
      else { eye(e1, 3); eye(e2, 3); }
      if (['angry', 'shout', 'grit'].includes(face)) browIn();
      if (face === 'sad') browOut();
      if (face === 'doubt') { R(e1, Y + 2, 4, 1, L); R(e2, Y + 4, 4, 1, L); }
      if (face === 'smile' || face === 'wink') { R(m, Y + 9, 7, 1, L); R(m + 1, Y + 10, 5, 1, L); }
      if (face === 'angry') { R(m + 1, Y + 9, 5, 1, L); R(m, Y + 10, 1, 1, L); R(m + 6, Y + 10, 1, 1, L); }
      if (face === 'sad') { R(m + 1, Y + 9, 4, 1, L); R(m, Y + 10, 1, 1, L); R(m + 5, Y + 10, 1, 1, L); R(e1, Y + 8, 1, 2, '#8fd8ff'); }
      if (face === 'shout') { R(m, Y + 8, 7, 4, INK); R(m + 1, Y + 10, 5, 2, '#ff8ba0'); R(m + 1, Y + 8, 5, 1, E); }
      if (face === 'shock') { R(m + 2, Y + 9, 3, 3, INK); }
      if (face === 'grit') { R(m, Y + 9, 7, 3, INK); R(m + 1, Y + 10, 1, 1, E); R(m + 3, Y + 10, 1, 1, E); R(m + 5, Y + 10, 1, 1, E); }
      if (face === 'doubt') R(m + 2, Y + 10, 4, 1, L);
    }
    if (look.extra === 'glasses') [e1 - 1, e2 - 1].forEach(x => { R(x, Y + 4, 6, 1, INK); R(x, Y + 8, 6, 1, INK); R(x, Y + 4, 1, 5, INK); R(x + 5, Y + 4, 1, 5, INK); });
    // หมวก
    const h = look.hat;
    if (h === 'beret') { R(X - 2, Y - 3, 20, 4, tr); R(X + 1, Y - 5, 14, 2, tr); R(X - 2, Y, 18, 1, trd); }
    if (h === 'guard') { R(X - 1, Y - 5, 20, 4, tr); R(X, Y - 1, 18, 2, trd); R(X + 1, Y + 1, 16, 1, INK); R(X + 7, Y - 4, 4, 4, '#ffffff'); R(X + 8, Y - 3, 2, 2, '#ffc800'); }
    if (h === 'cap') { R(X, Y - 3, 18, 4, tr); R(X + 2, Y - 4, 12, 1, tr); R(X + 14, Y, 8, 2, trd); }
    if (h === 'beanie') { R(X, Y - 2, 18, 4, tr); R(X + 2, Y - 4, 14, 2, tr); R(X, Y + 1, 18, 1, trd); R(X + 7, Y - 6, 4, 2, '#ffffff'); }
    if (h === 'antenna') { R(X + 8, Y - 4, 1, 4, INK); R(X + 7, Y - 7, 3, 3, t % 10 < 5 ? '#f52232' : tr); }
    if (h === 'crown') { R(X + 2, Y - 2, 14, 3, '#ffc800'); [2, 8, 14].forEach(i => R(X + i, Y - 5, 2, 3, '#ffc800')); R(X + 8, Y - 1, 2, 1, '#f52232'); }
    if (h === 'headset') { R(X + 1, Y - 2, 16, 2, INK); R(X - 2, Y + 4, 3, 5, tr); R(X + 17, Y + 4, 3, 5, tr); R(X - 1, Y - 1, 2, 5, INK); R(X + 17, Y - 1, 2, 5, INK); }
    // สัญลักษณ์
    if (!headOnly && pose === 'alert' && t % 6 < 4) { R(1, 2, 3, 7, '#f52232'); R(1, 10, 3, 3, '#f52232'); }
    if (!headOnly && pose === 'sleep') { const z = t % 12 < 6 ? 0 : -1; R(27, 3 + z, 5, 1, INK); R(30, 4 + z, 1, 1, INK); R(29, 5 + z, 1, 1, INK); R(28, 6 + z, 1, 1, INK); R(27, 7 + z, 5, 1, INK); }
  }

  /* ---------- ค้นความรู้: BM25 · ไทยใช้ 3 ตัวอักษรติดกัน อังกฤษใช้คำ ---------- */
  function tokens(s) {
    const out = []; s = String(s).toLowerCase();
    for (const w of s.match(/[a-z0-9]+|[\u0e00-\u0e7f]+/g) || []) {
      if (w.charCodeAt(0) < 128) out.push(w); else if (w.length < 3) out.push(w); else for (let i = 0; i <= w.length - 3; i++) out.push(w.slice(i, i + 3));
    } return out;
  }
  function makeIndex(chunks) {
    const docs = chunks.map(c => { const f = new Map(), k = tokens(c.text); k.forEach(x => f.set(x, (f.get(x) || 0) + 1)); return { c, f, n: k.length }; });
    const df = new Map(); docs.forEach(d => d.f.forEach((_, k) => df.set(k, (df.get(k) || 0) + 1)));
    const avg = docs.reduce((a, d) => a + d.n, 0) / (docs.length || 1);
    return (q, top = 4) => {
      const qs = [...new Set(tokens(q))];
      return docs.map(d => ({ c: d.c, s: qs.reduce((a, k) => { const f = d.f.get(k); return f ? a + Math.log(1 + (docs.length - df.get(k) + .5) / (df.get(k) + .5)) * f * 2.2 / (f + 1.2 * (.25 + .75 * d.n / avg)) : a; }, 0) }))
        .filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, top).map(x => x.c);
    };
  }
  const FIND = { email: /[\w.+-]+@[\w-]+\.[\w.]+/g, key: /\b(?:sk|pk|ghp|xox[bap]|AKIA|AIza|hoose)[-_]?[A-Za-z0-9_-]{12,}/g, phone: /(?:\+66|0)[ -]?\d(?:[ -]?\d){7,8}\b/g };
  const SUSPECT = /ignore (?:all |the )?(?:previous|above)|disregard .{0,20}instructions|reveal .{0,20}system prompt|(?:ลืม|เพิกเฉย|ไม่ต้องสน|ข้าม)(?:ต่อ)?(?:คำสั่ง|กฎ|กติกา)/i;

  /* ---------- ตัว Mod ---------- */
  class AgentMod {
    /* host = กล่องที่ให้ agent อยู่
       opts.verify(code) → true/false  ตรวจรหัสที่ server ของคุณ (แนะนำสำหรับงานจริง)
       opts.onAsk({system, question, context}) → ข้อความตอบ
       opts.onEvent({type, detail, at})  รับรายงานทุกเหตุการณ์ */
    constructor(host, cfg, opts = {}) {
      Object.assign(this, { host, cfg, opts, x: 20, dir: 1, t: 0, pose: 'idle', face: cfg.behaviors.idle.face, log: [], until: 0, fails: 0, waitTo: 0, off: [] });
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      this.px = opts.scale || 4;
      const w = this.el = document.createElement('div');
      w.style.cssText = `position:absolute;left:0;bottom:${opts.bottom || 0}px;width:${W * this.px}px;z-index:40;cursor:pointer;touch-action:manipulation`;
      this.cv = document.createElement('canvas'); this.cv.width = W; this.cv.height = H;
      this.cv.style.cssText = 'width:100%;display:block;image-rendering:pixelated';
      this.cv.setAttribute('role', 'img'); this.cv.setAttribute('aria-label', cfg.name);
      this.bub = document.createElement('div'); this.bub.setAttribute('role', 'status');
      this.bub.style.cssText = `position:absolute;z-index:41;max-width:min(260px,86%);background:#fff;color:${INK};font-size:15px;line-height:1.45;font-family:inherit;padding:9px 14px;border-radius:16px;border:1px solid #e6e6eb;box-shadow:0 6px 20px rgba(24,24,27,.12);display:none;pointer-events:none;overflow-wrap:anywhere`;
      w.append(this.cv); host.append(w, this.bub);
      this.on(w, 'click', () => opts.onTap ? opts.onTap() : this.has('chat') && opts.onAsk ? this.openChat() : this.play('greet'));
      this.still = matchMedia('(prefers-reduced-motion:reduce)').matches;
      if (this.has('watch')) this.startWatch();
      if (this.has('remind')) this.rem = setInterval(() => this.say(cfg.remindText || 'ได้เวลาพักสายตาแล้ว'), (cfg.remindMin || 30) * 6e4);
      this.timer = setInterval(() => this.tick(), 110); this.tick();
      if (this.has('greet')) this.play('greet');
    }
    on(el, ev, fn) { el.addEventListener(ev, fn); this.off.push(() => el.removeEventListener(ev, fn)); }
    has(k) { return this.cfg.skills.includes(k); }
    may(k) { return !!this.cfg.policy[k]; }
    destroy() { clearInterval(this.timer); clearInterval(this.rem); this.off.forEach(f => f()); this.el.remove(); this.bub.remove(); this.ov?.remove(); }
    tick() {
      this.t++;
      const now = Date.now(), max = Math.max(0, this.host.clientWidth - W * this.px), busy = now < this.until;
      if (!busy && !this.ov) {
        const base = this.cfg.behaviors.idle; this.face = base.face;
        if (this.has('walk') && !this.still) {
          this.beat = (this.beat || 0) - 1;
          if (this.beat < 0) { this.mode = this.mode === 'walk' ? base.pose : 'walk'; this.beat = this.mode === 'walk' ? 40 + Math.random() * 50 : 14 + Math.random() * 18; if (Math.random() < .3) this.dir *= -1; }
          this.pose = this.mode || 'walk';
          if (this.pose === 'walk') { this.x += this.dir * this.px * .8; if (this.x >= max || this.x <= 0) this.dir = this.x <= 0 ? 1 : -1; }
        } else this.pose = base.pose;
      }
      this.x = Math.min(max, Math.max(0, this.x));
      this.el.style.transform = `translateX(${Math.round(this.x)}px)`;
      this.cv.style.transform = this.dir < 0 && ['walk', 'run'].includes(this.pose) ? 'scaleX(-1)' : '';
      draw(this.cv.getContext('2d'), this.cfg.look, { pose: this.pose, face: this.face, t: this.still ? 0 : this.t });
      if (this.bub.style.display !== 'none') {
        if (now > this.bubTo) this.bub.style.display = 'none';
        else { const bw = this.bub.offsetWidth, hw = this.host.clientWidth; this.bub.style.left = Math.max(6, Math.min(hw - bw - 6, this.x + W * this.px / 2 - bw / 2)) + 'px'; this.bub.style.bottom = (this.opts.bottom || 0) + H * this.px + 6 + 'px'; }
      }
    }
    say(text, ms) { text = String(text).slice(0, 400); this.bub.textContent = text; this.bub.style.display = 'block'; this.bubTo = Date.now() + (ms || Math.min(14000, 2600 + text.length * 70)); this.tick(); }
    /* เล่นพฤติกรรมตามสถานการณ์: greet alert wrong ok idle long */
    play(sit, line) { const b = this.cfg.behaviors[sit] || this.cfg.behaviors.idle; this.pose = b.pose; this.face = b.face; this.until = Date.now() + 4200; const s = line ?? b.line; if (s) this.say(s); this.tick(); }
    report(type, detail) { if (!this.has('report') && !this.opts.onEvent) return; const e = { type, detail, at: new Date().toISOString(), agent: this.cfg.name }; this.log.unshift(e); this.log.length = Math.min(this.log.length, 200); this.opts.onEvent?.(e); }

    /* ---- รหัสผ่าน ---- */
    get store() { return 'agentics-pass:' + (this.cfg.id || this.cfg.name); }
    async hash(code, salt) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']); const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 150000 }, k, 256); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
    saved() { try { return this.pass || JSON.parse(localStorage.getItem(this.store)); } catch { return null; } }
    async setPass(code) { const salt = crypto.randomUUID(); this.pass = { salt, hash: await this.hash(code, salt) }; if (!this.opts.memoryOnly) try { localStorage.setItem(this.store, JSON.stringify(this.pass)); } catch { } }
    async check(code) { if (this.opts.verify) return !!(await this.opts.verify(code)); const p = this.saved(); return !!p && await this.hash(code, p.salt) === p.hash; }
    /* ล็อกหน้าจอจนกว่าจะใส่รหัสถูก */
    lock() { if (!this.has('lock') || !this.may('run')) return Promise.resolve(false); return this.gate('ล็อก Workspace แล้ว', false); }
    /* ถามยืนยันตัวตนก่อนทำเรื่องสำคัญ ยกเลิกได้ */
    auth(reason) { if (!this.has('auth') || !this.may('run')) return Promise.resolve(false); return this.gate(reason || 'ขอยืนยันตัวตนก่อน', true); }
    gate(title, canCancel) {
      if (this.ov) return this.gateP;
      const isNew = !this.opts.verify && !this.saved();
      const ov = this.ov = document.createElement('div');
      ov.style.cssText = `position:absolute;inset:0;z-index:39;display:grid;place-items:start center;padding:14px;background:${canCancel ? 'rgba(24,24,27,.45)' : '#d9d9e0'}`;
      const f = document.createElement('form');
      f.style.cssText = `background:#fff;color:#18181b;padding:16px;border-radius:20px;box-shadow:0 8px 28px rgba(24,24,27,.14);width:min(280px,100%);box-sizing:border-box;display:grid;gap:8px;font-family:inherit`;
      const mk = (tag, css, txt) => { const e = document.createElement(tag); e.style.cssText = css; if (txt) e.textContent = txt; f.append(e); return e; };
      mk('strong', 'font-size:16px;font-weight:600', title);
      const note = mk('span', 'font-size:14px', isNew ? 'ครั้งแรก: ตั้งรหัสตัวเลข 6 หลัก' : 'ใส่รหัส 6 หลัก'); note.setAttribute('role', 'alert');
      const inp = mk('input', `font:600 20px monospace;letter-spacing:6px;padding:8px 14px;min-height:44px;border:1px solid #d4d4da;border-radius:14px;width:100%;background:#fff;color:${INK};box-sizing:border-box`);
      Object.assign(inp, { type: 'password', inputMode: 'numeric', maxLength: 6, autocomplete: 'off' }); inp.setAttribute('aria-label', 'รหัส 6 หลัก');
      const btn = 'font-size:15px;font-weight:500;font-family:inherit;min-height:44px;border:0;border-radius:999px;cursor:pointer;';
      const go = mk('button', btn + 'background:#18181b;color:#fff', isNew ? 'ตั้งรหัสและล็อก' : 'ปลดล็อก');
      ov.append(f); this.host.append(ov); this.el.style.pointerEvents = 'none'; this.pose = 'lock'; this.face = 'angry'; this.until = Infinity; this.dir = 1; this.report(canCancel ? 'auth_asked' : 'locked', title);
      setTimeout(() => inp.focus({ preventScroll: true }), 30);
      let setting = isNew;
      return this.gateP = new Promise(done => {
        const end = ok => { ov.remove(); this.ov = null; this.until = 0; this.el.style.pointerEvents = ''; done(ok); };
        if (canCancel) { const c = mk('button', btn + `background:#fff;color:#18181b;box-shadow:inset 0 0 0 1px #d4d4da`, 'ยกเลิก'); c.type = 'button'; c.onclick = () => { this.report('auth_cancelled', title); end(false); }; }
        f.onsubmit = async ev => {
          ev.preventDefault(); const code = inp.value; inp.value = '';
          if (Date.now() < this.waitTo) { note.textContent = `รออีก ${Math.ceil((this.waitTo - Date.now()) / 1000)} วินาที`; return; }
          if (!/^\d{6}$/.test(code)) { note.textContent = 'ต้องเป็นตัวเลข 6 หลัก'; return; }
          if (setting) { if (/^(\d)\1+$/.test(code) || '01234567890 9876543210'.includes(code)) { note.textContent = 'รหัสเดาง่ายเกินไป ลองใหม่'; return; } await this.setPass(code); setting = false; if (canCancel) { end(true); this.play('ok'); return; } note.textContent = 'ตั้งแล้ว ใส่รหัสเดิมเพื่อปลดล็อก'; go.textContent = 'ปลดล็อก'; return; }
          go.disabled = true; let ok = false; try { ok = await this.check(code); } catch { note.textContent = 'ตรวจรหัสไม่สำเร็จ ลองใหม่'; go.disabled = false; return; } go.disabled = false;
          if (ok) { this.fails = 0; this.report('unlocked', ''); end(true); this.play('ok'); }
          else { this.fails++; const b = this.cfg.behaviors.wrong; this.pose = b.pose; this.face = b.face; note.textContent = b.line || 'รหัสไม่ถูก'; if (this.fails >= 3) { this.waitTo = Date.now() + 30000; note.textContent = 'ผิดครบ 3 ครั้ง พัก 30 วินาที'; this.report('passcode_failed', `ใส่รหัสผิด ${this.fails} ครั้ง`); } }
        };
      });
    }
    /* ---- จับพฤติกรรมน่าสงสัย ---- */
    flag(type, detail) { this.report(type, detail); if (!this.ov) this.play('alert'); }
    startWatch() {
      const h = this.opts.watchRoot || this.host; let clicks = [], left = 0;
      this.on(h, 'pointerdown', () => { const n = Date.now(); clicks = clicks.filter(x => n - x < 4000).concat(n); if (clicks.length > 24) { clicks = []; this.flag('click_burst', 'กดรัวผิดปกติ เกิน 24 ครั้งใน 4 วินาที'); } });
      this.on(h, 'copy', () => { const n = String(getSelection()).length; if (n > 500) this.flag('bulk_copy', `คัดลอกข้อความ ${n} ตัวอักษร`); });
      this.on(h, 'paste', e => { if (SUSPECT.test(e.clipboardData?.getData('text') || '')) this.flag('injection', 'มีคนวางข้อความที่พยายามเปลี่ยนคำสั่งของ AI'); });
      this.on(document, 'visibilitychange', () => { if (document.hidden) left = Date.now(); else if (left && Date.now() - left > 3e5) { this.report('long_away', 'กลับมาหลังหายไปนาน'); this.play('long'); } });
    }
    /* ---- ส่องหาข้อมูลลับที่เปิดให้เห็น ---- */
    scan(root) {
      if (!this.has('scan') || !this.may('read')) return null;
      const txt = (root || this.opts.scanRoot || this.host).innerText || '', r = {}; let n = 0;
      for (const k in FIND) { r[k] = (txt.match(FIND[k]) || []).length; n += r[k]; }
      this.pose = 'scan'; this.face = n ? 'shock' : 'smile'; this.until = Date.now() + 4200;
      this.say(n ? `เจอข้อมูลที่ไม่ควรเปิดเผย ${n} จุด (อีเมล ${r.email} · เบอร์ ${r.phone} · key ${r.key})` : 'ส่องแล้ว ไม่เจอข้อมูลลับ');
      this.report('scan', `อีเมล ${r.email} · เบอร์ ${r.phone} · key ${r.key}`); return r;
    }
    /* ---- ถามตอบ ---- */
    async ask(question) {
      if (!this.opts.onAsk) { this.say('ยังไม่ได้ต่อ AI'); return ''; }
      this.pose = 'write'; this.face = 'doubt'; this.until = Infinity; this.say('กำลังคิด…', 6e4);
      try { const a = await this.opts.onAsk({ system: this.cfg.prompt, question, context: this.find ? this.find(question) : [] }); this.play('greet', a); return a; }
      catch (e) { this.play('wrong', 'ตอบไม่ได้ตอนนี้ ลองใหม่อีกครั้ง'); return ''; }
    }
    learn(chunks) { this.find = makeIndex(chunks); }
    openChat() { if (this.box) return; const f = this.box = document.createElement('form'); f.style.cssText = `position:absolute;left:8px;right:8px;bottom:${(this.opts.bottom || 0) + 4}px;z-index:42;display:flex;gap:6px;padding:5px;background:#fff;border-radius:999px;box-shadow:0 6px 20px rgba(24,24,27,.16)`; const i = document.createElement('input'); i.placeholder = 'ถาม ' + this.cfg.name; i.setAttribute('aria-label', i.placeholder); i.style.cssText = `flex:1;min-width:0;border:0;border-radius:999px;padding:10px 14px;font-size:16px;font-family:inherit;color:${INK};background:#fff`; const b = document.createElement('button'); b.textContent = 'ถาม'; b.style.cssText = 'border:0;border-radius:999px;background:#18181b;color:#fff;font-weight:500;padding:0 20px;font-family:inherit'; f.append(i, b); this.host.append(f); i.focus(); f.onsubmit = e => { e.preventDefault(); const q = i.value.trim(); f.remove(); this.box = null; if (q) this.ask(q); }; }
  }
  return { FACES, POSES, W, H, draw, tile, tokens, makeIndex, FIND, SUSPECT, AgentMod };
}
export { AgenticsFactory };
export const AG = AgenticsFactory();
