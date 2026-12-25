// วัดและตัดบรรทัดภาษาไทย: ไทยไม่เว้นวรรคระหว่างคำ จึงตัดด้วย Intl.Segmenter และไม่แยกสระหรือวรรณยุกต์ออกจากตัวอักษร
import PDFDocument from 'pdfkit';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Span } from '../../../lib/md.ts';
export type Bit = { t: string; f: 'R' | 'B' | 'S' };
// src = ข้อความเดิมก่อนแทนตัวอักษรที่ฟอนต์ไม่มี (PowerPoint ใช้ฟอนต์ของเครื่องผู้เปิด จึงใช้ของเดิม)
export type Line = { bits: Bit[]; src: Span[]; w: number };
// ฟอนต์ฝังในไฟล์ PDF: Sarabun (ไทยและอังกฤษ) · DejaVu Sans สำหรับสัญลักษณ์ที่ Sarabun ไม่มี เช่น ☐ ✓
const dir = join(process.cwd(), 'server/fonts'), FILES = { R: 'Sarabun-Regular.ttf', B: 'Sarabun-SemiBold.ttf', S: 'DejaVuSans.ttf' } as const;
const data: Partial<Record<Bit['f'], Buffer>> = {}, load = (f: Bit['f']) => data[f] ??= readFileSync(join(dir, FILES[f]));
const SWAP: Record<string, string> = { '✅': '✓', '✔': '✓', '❌': '✗', '✖': '✗', '⭐': '★', '🌟': '★', '⬜': '☐', '🔲': '☐', '☑': '☑', '🔴': '●', '🟢': '●', '🟡': '●', '🟠': '●', '🔵': '●', '➡': '→', '⬅': '←', '\t': '  ', '\u00a0': ' ' };
const words = new Intl.Segmenter('th', { granularity: 'word' }), chars = new Intl.Segmenter('th', { granularity: 'grapheme' });
const CLOSE = /^[,.;:!?)\]}”’»%…ฯๆ]+$/, OPEN = /[(\[{“‘«฿$€#]$/;

export class Type {
  doc: any; missing = new Set<string>(); private memo = new Map<string, number>(); private has: Record<string, (c: number) => boolean> = {};
  constructor(opt: object = {}) {
    this.doc = new PDFDocument({ autoFirstPage: false, bufferPages: true, font: load('R') as any, ...opt });
    for (const f of ['R', 'B', 'S'] as const) { this.doc.registerFont(f, load(f)); this.doc.font(f); const k = this.doc._font.font; this.has[f] = (c) => k.hasGlyphForCodePoint(c); }
  }
  // แบ่งข้อความตามฟอนต์ที่มีตัวอักษรนั้น · ตัวที่ไม่มีฟอนต์ไหนรองรับแสดงเป็น □ และจดไว้บอกท้ายไฟล์
  bits(text: string, bold = false): Bit[] {
    const out: Bit[] = [], base = bold ? 'B' : 'R'; const put = (t: string, f: Bit['f']) => { const l = out[out.length - 1]; if (l?.f === f) l.t += t; else out.push({ t, f }); };
    for (const raw of text) {
      if (/[\ufe00-\ufe0f\u200b-\u200f\u2060\ufeff]/.test(raw)) continue; const c = SWAP[raw] ?? raw, n = c.codePointAt(0)!;
      if (this.has[base](n)) put(c, base); else if (this.has.S(n)) put(c, 'S'); else { this.missing.add(raw); put('□', 'S'); }
    }
    return out;
  }
  width(b: Bit, size: number): number { const k = b.f + b.t; let w = this.memo.get(k); if (w === undefined) { this.doc.font(b.f).fontSize(100); w = this.doc.widthOfString(b.t, { lineBreak: false }) as number; this.memo.set(k, w); } return w * size / 100; }
  wrap(spans: Span[], size: number, max: number): Line[] {
    const out: Line[] = []; let bits: Bit[] = [], src: Span[] = [], w = 0, gap = 0;
    const add = (l: Bit[], n: number, raw: Span, space = false) => { const q = src[src.length - 1]; if (q?.b === raw.b) q.t += raw.t; else src.push({ ...raw }); for (const b of l) { const p = bits[bits.length - 1]; if (p?.f === b.f) p.t += b.t; else bits.push({ ...b }); } w += n; gap = space ? gap + n : 0; };
    // ช่องว่างท้ายบรรทัดเก็บไว้ในข้อความ แต่ไม่นับความกว้าง
    const end = () => { out.push({ bits, src, w: w - gap }); bits = []; src = []; w = 0; gap = 0; };
    for (const s of spans) s.t.split('\n').forEach((row, i) => {
      if (i) end();
      for (const t of this.tokens(row)) {
        const space = !t.trim(), l = this.bits(t, s.b), n = l.reduce((x, b) => x + this.width(b, size), 0);
        if (space) { add(l, n, { t, b: s.b }, true); continue; }
        if (w + n > max && w) end();
        if (n <= max) { add(l, n, { t, b: s.b }); continue; }
        for (const { segment: g } of chars.segment(t)) { const x = this.bits(g, s.b), k = x.reduce((a, b) => a + this.width(b, size), 0); if (w + k > max && w) end(); add(x, k, { t: g, b: s.b }); }
      }
    });
    if (bits.length || !out.length) end(); return out;
  }
  // เครื่องหมายปิดติดกับคำหน้า เครื่องหมายเปิดติดกับคำหลัง
  private tokens(t: string): string[] {
    const out: string[] = []; for (const { segment: s } of words.segment(t)) { const p = out[out.length - 1]; if (p && p.trim() && s.trim() && p.length < 40 && (CLOSE.test(s) || OPEN.test(p))) out[out.length - 1] += s; else out.push(s); } return out;
  }
  // ความกว้างคอลัมน์ตามเนื้อหา ไม่แคบกว่าที่อ่านได้
  columns(rows: string[][], size: number, max: number): number[] {
    const n = rows[0].length, low = Math.min(max / n, size * 5), want = rows[0].map((_, i) => Math.max(low, Math.min(max * 0.6, Math.max(...rows.slice(0, 60).map((r) => this.wrap([{ t: r[i], b: true }], size, 1e6).reduce((m, l) => Math.max(m, l.w), 0) + size * 1.8)))));
    const sum = want.reduce((a, b) => a + b, 0); if (sum <= max) return want.map((w) => w * max / sum);
    const extra = sum - low * n, room = max - low * n; return want.map((w) => low + (w - low) * (extra ? room / extra : 0));
  }
}
export const text = (l: Line) => l.bits.map((b) => b.t).join('');
// ตารางกว้างเกินอ่านได้บนกระดาษ: เขียนเป็นแถวข้อความแทน เนื้อหาครบ
export const WIDE = 10;
export const wide = (rows: string[][]): Span[] => [{ t: rows.map((r) => r.join(' | ')).join('\n'), b: false }];
