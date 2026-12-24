// แก้ผลงานยาว: ให้ Claude แก้ทีละหัวข้อ (##) ในไฟล์ ไม่ต้องเขียนทั้งไฟล์ซ้ำ ส่วนที่ไม่ได้สั่งจึงคงอยู่ทุกตัวอักษร
// คำตอบถูกรวมกลับเป็นการแก้ของหัวข้อเดิมก่อนส่งให้หน้าจอและเก็บประวัติ
import { patch } from '../../lib/outcome.ts';
type Obj = Record<string, any>;
type Block = { from: number; head: string; title: string; text: string; raw?: Obj; fresh?: boolean };
const MAX = 200, obj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v), str = (v: unknown) => typeof v === 'string' ? v : '';
const body = (s: Obj) => (Array.isArray(s.points) ? s.points : []).map(str).join('\n');
// หัวข้อระดับ ## ที่ไม่ได้อยู่ในบล็อกโค้ด
function cut(text: string): string[] {
  const out: string[][] = [[]]; let code = false;
  for (const l of text.split('\n')) { if (/^\s*```/.test(l)) code = !code; if (!code && /^## \S/.test(l)) out.push([]); out.at(-1)!.push(l); }
  return out.map((x) => x.join('\n'));
}
// Claude ย่อของเดิมเป็นคำว่า "คงเดิม" แทนการเขียนจริง: ถ้ารับไว้เนื้อหาจะหาย
const LAZY = /คงเดิม|เหมือนเดิม|ไม่เปลี่ยนแปลง|unchanged|remains? the same|same as (before|above)/i;
const lazy = (was: string, now: string) => LAZY.test(now) && !LAZY.test(was) && now.length < was.length * 0.8;

export function splitWork(work: unknown): { work: unknown; back: (data: any) => any } | null {
  if (!obj(work) || !Array.isArray(work.sections)) return null; const old = work.sections.filter(obj), blocks: Block[] = [];
  old.forEach((s, from) => {
    const parts = s.points?.length === 1 ? cut(body(s)) : [], whole = parts.length < 3 || blocks.length + parts.length > MAX;
    if (whole) { blocks.push({ from, head: '', title: str(s.title), text: body(s), raw: s }); return; }
    parts.forEach((t, i) => { if (!i) { if (t.trim()) blocks.push({ from, head: '', title: str(s.title) + ' (ส่วนต้น)', text: t }); return; } const [h, ...rest] = t.split('\n'); blocks.push({ from, head: h, title: h.slice(3).trim(), text: rest.join('\n') }); });
  });
  const show = blocks.map((b, i) => ({ at: i + 1, title: b.title, points: b.raw ? b.raw.points : [b.text], who: str(old[b.from].who), ref: b.raw?.ref ?? 0 }));
  const back = (data: any) => {
    const changes = Array.isArray(data?.changes) ? data.changes : [], idx = (c: any) => Math.max(0, Math.min(blocks.length - 1, (Number(c?.at) || 1) - 1));
    for (const c of changes) if (c?.do === 'replace' && obj(c.section) && blocks.length && lazy(blocks[idx(c)].text, body(c.section))) throw new Error('ย่อเนื้อหาเดิม');
    const mine = changes.map((c: any) => obj(c?.section) ? { ...c, section: { s: c.section, near: blocks[idx(c)], add: c.do === 'add' } } : c);
    const now = patch<Block>(blocks, mine, ({ s, near, add }: { s: Obj; near: Block; add: boolean }) => {
      if (!near || near.raw) return { from: near?.from ?? -1, head: '', title: str(s.title), text: body(s), raw: s, fresh: add };
      // ช่วงบรรทัดว่างท้ายหัวข้อเป็นของไฟล์ ไม่ใช่ของ Claude
      const title = str(s.title).trim() || near.title, text = (near.head ? body(s).replace(/^\s*## [^\n]*\n/, '') : body(s)).trimEnd(), tail = near.text.match(/\n*$/)?.[0] ?? '';
      return add ? { from: near.from, head: '## ' + title, title, text, fresh: true } : { from: near.from, head: near.head && '## ' + title, title, text: text + tail };
    });
    const out: Obj[] = [];
    old.forEach((s, from) => {
      const kept = now.filter((b) => b.from === from && !(b.raw && b.fresh)), was = blocks.filter((b) => b.from === from), split = !was[0]?.raw;
      if (!kept.length) out.push({ do: 'remove', at: from + 1 });
      else if (split) { const text = kept.map((b) => b.head ? b.head + (b.text ? '\n' + b.text : '') : b.text).join('\n'); if (text !== body(s)) out.push({ do: 'replace', at: from + 1, section: { title: str(s.title), points: [text], who: str(s.who), ref: s.ref ?? 0 } }); }
      else if (kept[0].raw !== s) out.push({ do: 'replace', at: from + 1, section: kept[0].raw });
      now.filter((b) => b.from === from && b.raw && b.fresh).forEach((b) => out.push({ do: 'add', at: from + 1, section: b.raw }));
    });
    if (!old.length) now.forEach((b) => out.push({ do: 'add', at: 1, section: b.raw }));
    return { ...data, changes: out };
  };
  return { work: { ...work, sections: show }, back };
}
