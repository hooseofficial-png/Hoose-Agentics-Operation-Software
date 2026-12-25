// Markdown → ชิ้นข้อความ สำหรับไฟล์ที่ส่งออก · กติกาเดียวกับตัวแสดงบนหน้าจอ (design/prototype/Md.dc.html)
// server/test/export.test.ts เทียบกับตัวบนหน้าจอ แก้ที่หนึ่งต้องแก้อีกที่
export type Span = { t: string; b: boolean };
export type Block = { k: 'h'; n: number; t: string } | { k: 'p'; s: Span[] } | { k: 'li'; d: number; mark: string; s: Span[] } | { k: 'code'; t: string } | { k: 'hr' } | { k: 'tb'; rows: string[][] };
const LINE = 1500, PARA = 4000;
const plain = (t: string) => t.length > PARA ? t : t.replace(/!\[([^\]]*)\]\([^)]*\)/g, 'รูป: $1').replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s[^)]*)?\)/g, '$1 ($2)').replace(/`([^`]+)`/g, '$1');
const bare = (t: string) => plain(t).replace(/\*\*|__/g, '');
const spans = (t: string): Span[] => t.length > PARA ? [{ t, b: false }] : plain(t).split(/(\*\*[^*]+\*\*|__[^_]+__)/).filter(Boolean).map((x) => /^(\*\*|__).+\1$/.test(x) ? { t: x.slice(2, -2), b: true } : { t: x, b: false });
const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((x) => bare(x.replace(/\\\|/g, '|').trim()));
export function parse(text: unknown): Block[] {
  const L = String(text ?? '').replace(/\r/g, '').split('\n'), out: Block[] = []; let para: string[] = [];
  const flush = () => { if (para.length) out.push({ k: 'p', s: spans(para.join('\n')) }); para = []; };
  for (let i = 0; i < L.length; i++) {
    const l = L[i], next = L[i + 1] ?? ''; let m: RegExpMatchArray | null;
    if (l.length > LINE) { flush(); out.push({ k: 'p', s: [{ t: l, b: false }] }); continue; }
    if (/^\s*```/.test(l)) { flush(); const c: string[] = []; for (i++; i < L.length && !/^\s*```/.test(L[i]); i++) c.push(L[i]); out.push({ k: 'code', t: c.join('\n') }); }
    else if (!l.trim()) flush();
    else if ((m = l.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*$/))) { flush(); out.push({ k: 'h', n: m[1].length, t: bare(m[2]) }); }
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { flush(); out.push({ k: 'hr' }); }
    else if (l.includes('|') && next.length <= LINE && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(next) && next.includes('-')) {
      flush(); const head = cells(l), rows = [head]; for (i += 2; i < L.length && L[i].length <= LINE && L[i].includes('|') && L[i].trim(); i++) rows.push(cells(L[i])); i--;
      out.push({ k: 'tb', rows: rows.map((r) => Array.from({ length: head.length }, (_, k) => r[k] ?? '')) });
    }
    else if ((m = l.match(/^(\s*)([-*+•]|\d+[.)])\s+(.*)$/))) { flush(); const box = m[3].match(/^\[([ xX])\]\s+(.*)$/); out.push({ k: 'li', d: Math.min(3, Math.floor(m[1].replace(/\t/g, '  ').length / 2)), mark: box ? (box[1] === ' ' ? '☐' : '☑') : /^\d/.test(m[2]) ? m[2] : '•', s: spans(box ? box[2] : m[3]) }); }
    else para.push(l.replace(/^\s*>\s?/, ''));
  }
  flush(); return out;
}
