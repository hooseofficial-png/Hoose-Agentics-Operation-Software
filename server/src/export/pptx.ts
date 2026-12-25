// ผลงาน → PowerPoint 16:9 · ข้อความและตารางแก้ต่อได้ใน PowerPoint, Keynote และ Google Slides · เขียน OOXML เอง ไม่เพิ่ม dependency
import { crc32, deflateRawSync } from 'node:zlib';
import { Type, wide, WIDE, type Line } from './text.ts';
import { day, type Doc } from './source.ts';
import type { Block, Span } from '../../../lib/md.ts';
const E = 12700, W = 960, H = 540, X = 48, FULL = W - X * 2, TOP = 116, END = 496, BODY = END - TOP, FACE = 'Tahoma';
// Tahoma กว้างกว่า Sarabun ที่ใช้วัด จึงเผื่อไว้ ข้อความจะไม่ล้นสไลด์
const LOOSE = 1.24, emu = (n: number) => Math.round(n * E);
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
type Para = { s: Span[]; size: number; h: number; ink?: string; mark?: string; d?: number; face?: string; gap: number };
type Item = { k: 'text'; l: Para[]; h: number } | { k: 'table'; cols: number[]; rows: { c: string[]; h: number }[]; h: number };
type Slide = { kick: string; title: string; items: Item[]; h: number };

const run = (t: string, p: { size: number; b?: boolean; ink?: string; face?: string }) => `<a:r><a:rPr lang="th-TH" sz="${Math.round(p.size * 100)}" b="${p.b ? 1 : 0}" dirty="0"><a:solidFill><a:srgbClr val="${p.ink ?? '18181B'}"/></a:solidFill><a:latin typeface="${p.face ?? FACE}"/><a:cs typeface="${FACE}"/></a:rPr><a:t>${esc(t)}</a:t></a:r>`;
const runs = (s: Span[], p: { size: number; ink?: string; face?: string }) => s.map((x) => x.t.split('\n').map((t) => t ? run(t, { ...p, b: x.b }) : '').join('<a:br/>')).join('');
const bullet = (m: string) => { const n = m.match(/^(\d+)([.)])$/); return n && +n[1] >= 1 && +n[1] <= 32767 ? `<a:buFont typeface="+mj-lt"/><a:buAutoNum type="${n[2] === '.' ? 'arabicPeriod' : 'arabicParenR'}" startAt="${+n[1]}"/>` : `<a:buFont typeface="${m === '•' ? 'Arial' : 'Segoe UI Symbol'}"/><a:buChar char="${esc(m)}"/>`; };
const para = (p: Para) => { const d = p.d === undefined ? 0 : 22 + p.d * 20; return `<a:p><a:pPr marL="${emu(d)}" indent="${p.mark ? emu(-22) : 0}"><a:lnSpc><a:spcPct val="110000"/></a:lnSpc><a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="${p.gap * 100}"/></a:spcAft>${p.mark ? bullet(p.mark) : '<a:buNone/>'}</a:pPr>${runs(p.s, p)}</a:p>`; };
const box = (id: number, name: string, x: number, y: number, w: number, h: number, body: string, o: { ph?: string; anchor?: string } = {}) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr${o.ph ? '' : ' txBox="1"'}/><p:nvPr>${o.ph ? `<p:ph type="${o.ph}"/>` : ''}</p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${o.anchor ?? 't'}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${body}</p:txBody></p:sp>`;
const line = (t: string, size: number, ink: string, b = false, algn = 'l') => `<a:p><a:pPr algn="${algn}"><a:buNone/></a:pPr>${run(t, { size, ink, b })}</a:p>`;
const grid = (id: number, y: number, t: Extract<Item, { k: 'table' }>) => {
  const none = ['lnL', 'lnR', 'lnT'].map((n) => `<a:${n} w="0"><a:noFill/></a:${n}>`).join('');
  return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="ตาราง ${id}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${emu(X)}" y="${emu(y)}"/><a:ext cx="${emu(FULL)}" cy="${emu(t.h)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>${t.cols.map((c) => `<a:gridCol w="${emu(c)}"/>`).join('')}</a:tblGrid>${t.rows.map((r, i) => `<a:tr h="${emu(r.h)}">${r.c.map((c) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p>${c ? runs([{ t: c, b: !i }], { size: 12 }) : '<a:endParaRPr lang="th-TH" sz="1200"/>'}</a:p></a:txBody><a:tcPr marL="${emu(6)}" marR="${emu(6)}" marT="${emu(5)}" marB="${emu(5)}">${none}<a:lnB w="6350"><a:solidFill><a:srgbClr val="D9D9DF"/></a:solidFill></a:lnB>${i ? '<a:noFill/>' : '<a:solidFill><a:srgbClr val="F4F4F7"/></a:solidFill>'}</a:tcPr></a:tc>`).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
};

// จัดเนื้อหาลงสไลด์: หัวข้อใหญ่ขึ้นสไลด์ใหม่ · ยาวเกินหนึ่งสไลด์ต่อสไลด์ถัดไป ไม่ตัดเนื้อหาทิ้ง
function slides(d: Doc, T: Type): Slide[] {
  const all: Slide[] = []; let s!: Slide;
  const tight = (t: string, size: number, rows: number) => { const L = T.wrap([{ t, b: true }], size, FULL / LOOSE); return L.length <= rows ? '' : span(L.slice(0, rows)).map((x) => x.t).join('').trimEnd() + '…'; };
  const span = (l: Line[]): Span[] => l.flatMap((x) => x.src);
  const more = () => { s = { title: s.title.replace(/ \(ต่อ\)$/, '') + ' (ต่อ)', kick: s.kick, items: [], h: 0 }; all.push(s); };
  // หัวเรื่องที่ยาวเกินที่ย่อไว้บนหัวสไลด์ และเขียนเต็มในเนื้อหา
  const open = (title: string, kick: string[]) => {
    const k = kick.join(' · '), a = tight(title, 19, 2), b = tight(k, 11, 1); s = { title: a || title, kick: b || k, items: [], h: 0 }; all.push(s);
    if (b) put([{ t: k, b: false }], { size: 11, ink: '6F727A' }); if (a) put([{ t: title, b: true }], {});
  };
  const put = (src: Span[], o: { size?: number; mark?: string; d?: number; ink?: string; face?: string; gap?: number }) => {
    const size = o.size ?? 16, lh = size * 1.42, gap = o.gap ?? 6, max = (FULL - (o.d === undefined ? 0 : 22 + o.d * 20)) / LOOSE;
    // วัดทีละบรรทัดที่คนขึ้นไว้ เพื่อแบ่งสไลด์ตรงรอยต่อโดยไม่ใส่ตัวขึ้นบรรทัดเพิ่ม
    const rows: Span[][] = [[]]; for (const x of src) x.t.split('\n').forEach((t, i) => { if (i) rows.push([]); if (t) rows.at(-1)!.push({ t, b: x.b }); });
    let first = true;
    rows.forEach((r, i) => {
      let L = T.wrap(r, size, max);
      while (L.length) {
        let n = Math.floor((BODY - s.h) / lh); if (n < Math.min(L.length, 2)) { more(); n = Math.floor(BODY / lh); }
        const part = L.slice(0, n); L = L.slice(n); const g = i === rows.length - 1 && !L.length ? gap : 0, h = part.length * lh + g;
        const p: Para = { s: span(part), size, h, gap: g, ink: o.ink, face: o.face, d: o.d, mark: first ? o.mark : undefined }; first = false;
        const it = s.items.at(-1); if (it?.k === 'text') { it.l.push(p); it.h += h; } else s.items.push({ k: 'text', l: [p], h }); s.h += h;
      }
    });
  };
  const table = (rows: string[][]) => {
    const size = 12, lh = 19.5, pad = 11, cols = T.columns(rows, size, FULL), most = Math.floor(BODY / 2 / lh);
    const lay = (r: string[], b: boolean) => { const c = r.map((t, i) => T.wrap([{ t, b }], size, (cols[i] - 12) / LOOSE)), n = Math.max(...c.map((l) => l.length)), out: { c: string[]; h: number }[] = []; if (n <= most) return [{ c: r, h: n * lh + pad }]; for (let k = 0; k < n; k += most) { const q = c.map((l) => l.slice(k, k + most)); out.push({ c: q.map((l) => span(l).map((x) => x.t).join('').trimEnd()), h: Math.max(...q.map((l) => l.length)) * lh + pad }); } return out; };
    const head = lay(rows[0], true)[0]; let t: Extract<Item, { k: 'table' }> | null = null;
    const start = () => { t = { k: 'table', cols, rows: [head], h: head.h }; s.items.push(t); s.h += head.h; };
    for (const r of rows.slice(1).flatMap((r) => lay(r, false))) { if (!t) { if (s.h && s.h + head.h + r.h > BODY) more(); start(); } else if (s.h + r.h > BODY) { more(); start(); } t!.rows.push(r); t!.h += r.h; s.h += r.h; }
    if (!t) { if (s.h + head.h > BODY) more(); start(); } s.h += 10;
  };
  let base: string[] = [], bare = false;   // bare = สไลด์เปิดของส่วนนี้ ยังไม่มีเนื้อหา
  const block = (b: Block) => {
    // หัวข้อซ้อนหัวข้อโดยไม่มีเนื้อหาคั่น: ไม่ทำสไลด์เปล่า หัวข้อแรกไปอยู่บรรทัดเล็กด้านบน
    if (b.k === 'h' && b.n <= 2) { const kick = s.items.length || bare ? base : [s.kick, s.title].filter(Boolean); if (!s.items.length) all.pop(); open(b.t, kick); bare = false; }
    else if (b.k === 'h') { if (s.h + 60 > BODY) more(); put([{ t: b.t, b: true }], { size: 18, gap: 4 }); }
    else if (b.k === 'p') put(b.s, {}); else if (b.k === 'li') put(b.s, { mark: b.mark, d: b.d, gap: 4 }); else if (b.k === 'code') put([{ t: b.t, b: false }], { size: 12, face: 'Courier New', ink: '3A3D44' });
    else if (b.k === 'tb') b.rows[0].length > WIDE ? put(wide(b.rows), { size: 12 }) : table(b.rows);
  };
  for (const p of d.parts) { base = [p.title, p.by].filter(Boolean); open(p.title || d.name, [p.by].filter(Boolean)); bare = true; p.blocks.forEach(block); }
  return all;
}

const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"', XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/', CT = 'application/vnd.openxmlformats-officedocument.presentationml.';
const tree = (x: string) => `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${x}</p:spTree></p:cSld>`;
const rels = (l: [string, string][]) => XML + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${l.map(([t, to], i) => `<Relationship Id="rId${i + 1}" Type="${t.startsWith('http') ? t : REL + t}" Target="${to}"/>`).join('')}</Relationships>`;
const color = (n: string, v: string) => `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`, fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', font = `<a:latin typeface="${FACE}"/><a:ea typeface=""/><a:cs typeface="${FACE}"/>`;
const THEME = XML + `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Plain"><a:themeElements><a:clrScheme name="Plain">${[['dk1', '18181B'], ['lt1', 'FFFFFF'], ['dk2', '3A3D44'], ['lt2', 'F4F4F7'], ['accent1', '1D4ED8'], ['accent2', '1B7F51'], ['accent3', 'B45309'], ['accent4', 'D93036'], ['accent5', '6F727A'], ['accent6', '0E7490'], ['hlink', '1D4ED8'], ['folHlink', '6F727A']].map(([n, v]) => color(n, v)).join('')}</a:clrScheme><a:fontScheme name="Plain"><a:majorFont>${font}</a:majorFont><a:minorFont>${font}</a:minorFont></a:fontScheme><a:fmtScheme name="Plain"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${[6350, 12700, 19050].map((w) => `<a:ln w="${w}">${fill}</a:ln>`).join('')}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
const blank = box(2, 'หัวข้อ', X, 58, FULL, 46, '<a:p><a:endParaRPr lang="th-TH"/></a:p>', { ph: 'title', anchor: 'ctr' });
const style = (n: string, sz: number) => `<p:${n}><a:lvl1pPr algn="l"><a:buNone/><a:defRPr sz="${sz}"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl1pPr></p:${n}>`;
const MASTER = XML + `<p:sldMaster ${NS}>${tree(blank).replace('<p:cSld>', '<p:cSld><p:bg><p:bgPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>')}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles>${style('titleStyle', 2600)}${style('bodyStyle', 1600)}${style('otherStyle', 1600)}</p:txStyles></p:sldMaster>`;
const LAYOUT = XML + `<p:sldLayout ${NS} type="titleOnly" preserve="1">${tree(blank).replace('<p:cSld>', '<p:cSld name="หัวข้อและเนื้อหา">')}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

export function pptx(d: Doc): Buffer {
  const T = new Type(), list = slides(d, T), foot = (n: number) => box(90, 'ท้ายสไลด์', X, 508, FULL - 90, 14, line(d.name + ' · ' + d.label, 9, '6F727A')) + box(91, 'เลขสไลด์', W - X - 80, 508, 80, 14, line(String(n), 9, '6F727A', false, 'r'));
  const pages = [tree(box(2, 'ชื่อผลงาน', X, 150, FULL, 150, line(d.name, d.name.length > 60 ? 30 : 38, '18181B', true), { ph: 'title', anchor: 'b' }) + box(3, 'รายละเอียด', X, 316, FULL, 24, line([d.space, d.label, day(d.at)].filter(Boolean).join(' · '), 14, '6F727A'))),
    ...list.map((s, i) => {
      let id = 10, y = TOP; const size = T.wrap([{ t: s.title, b: true }], 26, FULL / LOOSE).length > 1 ? 19 : 26;
      const body = s.items.map((it) => { const at = y; y += it.h + (it.k === 'table' ? 10 : 0); return it.k === 'text' ? box(id++, 'เนื้อหา ' + id, X, at, FULL, it.h, it.l.map(para).join('')) : grid(id++, at, it); }).join('');
      return tree(box(2, 'หัวข้อ', X, 54, FULL, 52, line(s.title, size, '18181B', true), { ph: 'title', anchor: 'ctr' }) + (s.kick ? box(3, 'ที่มา', X, 32, FULL, 16, line(s.kick, 11, '6F727A')) : '') + body + foot(i + 2));
    })];
  const n = pages.length, iso = d.at.toISOString().slice(0, 19) + 'Z', f: [string, string][] = [
    ['[Content_Types].xml', XML + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="${CT}presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${CT}slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${CT}slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>${pages.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="${CT}slide+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', rels([['officeDocument', 'ppt/presentation.xml'], ['http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ['extended-properties', 'docProps/app.xml']])],
    ['docProps/core.xml', XML + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(d.name)}</dc:title><dc:subject>${esc(d.label)}</dc:subject><cp:keywords>asset ${d.asset}${d.round ? ' round ' + d.round : ''}</cp:keywords><dcterms:created xsi:type="dcterms:W3CDTF">${iso}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${iso}</dcterms:modified></cp:coreProperties>`],
    ['docProps/app.xml', XML + `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Slides>${n}</Slides></Properties>`],
    ['ppt/presentation.xml', XML + `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${pages.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${emu(W)}" cy="${emu(H)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`],
    ['ppt/_rels/presentation.xml.rels', rels([['slideMaster', 'slideMasters/slideMaster1.xml'], ['theme', 'theme/theme1.xml'], ...pages.map((_, i): [string, string] => ['slide', `slides/slide${i + 1}.xml`])])],
    ['ppt/theme/theme1.xml', THEME], ['ppt/slideMasters/slideMaster1.xml', MASTER], ['ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['slideLayout', '../slideLayouts/slideLayout1.xml'], ['theme', '../theme/theme1.xml']])],
    ['ppt/slideLayouts/slideLayout1.xml', LAYOUT], ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['slideMaster', '../slideMasters/slideMaster1.xml']])],
    ...pages.flatMap((p, i): [string, string][] => [[`ppt/slides/slide${i + 1}.xml`, XML + `<p:sld ${NS}>${p}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`], [`ppt/slides/_rels/slide${i + 1}.xml.rels`, rels([['slideLayout', '../slideLayouts/slideLayout1.xml']])]])];
  return zip(f);
}
// ZIP แบบ deflate ขั้นต่ำที่ Office อ่านได้
function zip(files: [string, string][]): Buffer {
  const out: Buffer[] = [], dir: Buffer[] = []; let at = 0;
  for (const [name, body] of files) {
    const n = Buffer.from(name), raw = Buffer.from(body), z = deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46), sum = crc32(raw);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(0x21, 12); h.writeUInt32LE(sum, 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 28); c.writeUInt32LE(at, 42); out.push(h, n, z); dir.push(c, n); at += 30 + n.length + z.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16); return Buffer.concat([...out, d, e]);
}
