// ผลงาน → PDF A4 · ฝังฟอนต์ไทย เปิดที่ไหนก็หน้าตาเหมือนกัน
import { Type, text, wide, WIDE, type Line } from './text.ts';
import { day, type Doc } from './source.ts';
import type { Block, Span } from '../../../lib/md.ts';
const W = 595.28, H = 841.89, X = 56, TOP = 56, END = H - 64, FULL = W - X * 2, INK = '#18181B', SOFT = '#6F727A', RULE = '#D9D9DF';
export function pdf(d: Doc): Promise<Buffer> {
  const T = new Type({ size: 'A4', margin: 0, lang: 'th', info: { Title: d.name, Subject: d.label, Keywords: 'asset ' + d.asset + (d.round ? ' round ' + d.round : ''), CreationDate: d.at } }), g = T.doc, out: Buffer[] = []; let y = TOP;
  const done = new Promise<Buffer>((ok, bad) => { g.on('data', (c: Buffer) => out.push(c)); g.on('end', () => ok(Buffer.concat(out))); g.on('error', bad); });
  const page = () => { g.addPage(); y = TOP; }, room = (h: number) => { if (y + h > END && y > TOP) page(); };
  // ข้อความจริงของบรรทัดแนบไปด้วย คัดลอกและค้นใน PDF จึงได้ภาษาไทยที่เรียงถูก
  const draw = (l: Line, x: number, at: number, size: number, ink: string) => { const t = text(l).trimEnd(); if (!t) return; g.markContent('Span', { actual: t }); for (const b of l.bits) { g.font(b.f).fontSize(size).fillColor(ink).text(b.t, x, at, { lineBreak: false, baseline: 'alphabetic' }); x += T.width(b, size); } g.endMarkedContent(); };
  const say = (s: Span[], o: { size?: number; lh?: number; x?: number; ink?: string; after?: number; mark?: string; keep?: number } = {}) => {
    const { size = 10.5, lh = size * 1.6, x = 0, ink = INK, after = 6 } = o, L = T.wrap(s, size, FULL - x); room(Math.min(L.length, 2) * lh + (o.keep ?? 0));
    L.forEach((l, i) => { room(lh); if (!i && o.mark) { const m = T.wrap([{ t: o.mark, b: false }], size, 60)[0]; draw(m, X + x - Math.max(14, m.w + 5), y + lh * 0.7, size, SOFT); } draw(l, X + x, y + lh * 0.7, size, ink); y += lh; }); y += after;
  };
  const table = (rows: string[][]) => {
    const size = 9, lh = 14, pad = 5, cols = T.columns(rows, size, FULL), most = Math.floor((END - TOP) / 2 / lh);
    const lay = (r: string[], b: boolean) => r.map((c, i) => T.wrap([{ t: c, b }], size, cols[i] - pad * 2)), head = lay(rows[0], true).map((c) => c.slice(0, most)), high = (r: Line[][]) => Math.max(...r.map((c) => c.length)) * lh + pad * 2;
    const row = (r: Line[][], top: boolean) => { const h = high(r); if (top) g.rect(X, y, FULL, h).fill('#F4F4F7'); let x = X; r.forEach((c, i) => { c.forEach((l, k) => draw(l, x + pad, y + pad + k * lh + lh * 0.72, size, INK)); x += cols[i]; }); g.moveTo(X, y + h).lineTo(X + FULL, y + h).lineWidth(0.5).stroke(RULE); y += h; };
    y += 2; let first = true;
    for (const r of rows.slice(1).map((r) => lay(r, false))) for (let k = 0; k < Math.max(...r.map((c) => c.length)); k += most) { const p = r.map((c) => c.slice(k, k + most)); if (first || y + high(p) > END) { if (!first || y + high(head) + high(p) > END) { if (y > TOP) page(); } row(head, true); first = false; } row(p, false); }
    if (first) { room(high(head)); row(head, true); } y += 10;
  };
  const block = (b: Block) => {
    if (b.k === 'h') { y += b.n < 3 ? 6 : 3; say([{ t: b.t, b: true }], { size: [14, 12.5, 11.5][b.n - 1] ?? 10.5, after: 3, keep: 34 }); }
    else if (b.k === 'p') say(b.s); else if (b.k === 'li') say(b.s, { x: 16 + b.d * 16, mark: b.mark, after: 2 });
    else if (b.k === 'hr') { room(14); g.moveTo(X, y + 5).lineTo(X + FULL, y + 5).lineWidth(0.5).stroke(RULE); y += 14; }
    else if (b.k === 'code') { y += 2; say([{ t: b.t, b: false }], { size: 9, lh: 14, x: 12, ink: '#3A3D44' }); }
    else if (b.rows[0].length > WIDE) say(wide(b.rows), { size: 9, lh: 14 }); else table(b.rows);
  };
  page(); say([{ t: d.name, b: true }], { size: 21, lh: 31, after: 2 }); say([{ t: [d.space, d.label, day(d.at)].filter(Boolean).join(' · '), b: false }], { size: 9, ink: SOFT, after: 14 });
  d.parts.forEach((p, i) => { if (i) y += 10; if (p.title) say([{ t: p.title, b: true }], { size: 15, lh: 23, after: 1, keep: 40 }); if (p.by) say([{ t: p.by, b: false }], { size: 9, ink: SOFT, after: 5, keep: 20 }); p.blocks.forEach((b, k) => { const n = p.blocks[k + 1]; block(b); if (b.k === 'li' && n?.k !== 'li') y += 5; }); });
  if (T.missing.size) { y += 10; say([{ t: 'หมายเหตุ: □ คือตัวอักษรที่ฟอนต์ในไฟล์นี้ไม่รองรับ ' + T.missing.size + ' ตัว · ดูตัวเต็มได้ใน Library', b: false }], { size: 8.5, ink: SOFT }); }
  const n = g.bufferedPageRange().count, foot = T.wrap([{ t: d.name, b: false }], 8, FULL - 150)[0];
  for (let i = 0; i < n; i++) { g.switchToPage(i); draw(foot, X, H - 34, 8, SOFT); const r = T.wrap([{ t: d.label + ' · หน้า ' + (i + 1) + ' / ' + n, b: false }], 8, 200)[0]; draw(r, W - X - r.w, H - 34, 8, SOFT); }
  g.end(); return done;
}
