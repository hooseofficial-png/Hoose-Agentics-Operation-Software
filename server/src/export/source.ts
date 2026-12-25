// เนื้อหาที่จะส่งออก: อ่านจาก server เท่านั้น ไม่รับเนื้อหาจากหน้าจอ · บอกได้เสมอว่าไฟล์มาจากรอบไหน
import { Err, spaceOf, type Q } from '../space.ts';
import { round as roundOf } from '../outcomes.ts';
import { parse, type Block } from '../../../lib/md.ts';
export type Part = { title: string; by: string; blocks: Block[] };
export type Doc = { name: string; label: string; round: number | null; asset: string; space: string; at: Date; parts: Part[] };
type Sect = { title: string; points: string[]; by: string };
const MAX = 300_000, ROWS = 12_000;
const list = (v: unknown): any[] => Array.isArray(v) ? v : [], str = (v: unknown) => typeof v === 'string' ? v : v == null ? '' : String(v);
// ตัวควบคุมที่มองไม่เห็นและครึ่งตัวอักษรทำให้ไฟล์ PowerPoint เปิดไม่ได้
const clean = (t: string) => (t as any).toWellFormed().replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ufffe\uffff]/g, '');
const flat = (t: string) => t.replace(/[\s·]+/g, '');
const same = (a: Sect[], b: Sect[]) => a.length === b.length && a.every((s, i) => flat(s.title) === flat(b[i].title) && flat(s.points.join('')) === flat(b[i].points.join('')));
const fromRound = (b: any): Sect[] => list(b?.sections).map((s) => ({ title: str(s?.title), points: list(s?.points).map(str), by: [str(s?.who), s?.ref ? 'REF ' + s.ref : ''].filter(Boolean).join(' · ') }));
const fromScreen = (body: unknown): Sect[] => (typeof body === 'string' && body ? [{ t: '', p: body }] : list(body)).filter((b) => b && typeof b === 'object').map((b: any) => ({ title: str(b.t), points: Array.isArray(b.p) ? b.p.map(str) : [str(b.p)], by: [str(b.who), str(b.ref)].filter(Boolean).join(' · ') }));
// หลายข้อ = รายการ · ข้อเดียวคือ Markdown ทั้งก้อน
const blocks = (p: string[]): Block[] => p.length > 1 && !p.some((x) => x.includes('\n')) ? p.filter((x) => x.trim()).flatMap((x) => { const b = parse(x); return b.length === 1 && b[0].k === 'p' ? [{ k: 'li' as const, d: 0, mark: '•', s: b[0].s }] : b; }) : p.flatMap((x) => parse(x));

// ไฟล์จาก Office มักขึ้นต้นด้วยหัวข้อเดียวกับชื่อไฟล์ ไม่ต้องพิมพ์ซ้ำสองบรรทัด
const untwin = (title: string, b: Block[]) => b[0]?.k === 'h' && b[0].t.trim() === title ? b.slice(1) : b;

export async function source(db: Q, me: string, ws: unknown, asset: unknown, n: string | null): Promise<Doc> {
  if (typeof asset !== 'string' || !/^[\w-]{1,80}$/.test(asset)) throw new Err(400, 'asset', 'รหัสผลงานไม่ถูกต้อง');
  const at = await spaceOf(db, me, ws);
  // ชิ้นที่อยู่ใน Library ตอนนี้ (ชุดกลางถ้าเป็น Workspace ร่วม)
  const mine = (await db.query(`select x as item from jsonb_array_elements(coalesce((select case when jsonb_typeof(s.data->'assets') = 'array' then s.data->'assets' end from eco_shared_space s where s.owner_id = $1 and s.space_id = $2 and exists (select 1 from eco_party_members m where m.owner_id = $1 and m.space_id = $2)),
    (select case when jsonb_typeof(a.data->'spaces'->$2->'assets') = 'array' then a.data->'spaces'->$2->'assets' end from eco_app_state a where a.account_id = $1), '[]')) x where x->>'id' = $3 limit 1`, [at.owner, at.space, asset])).rows[0]?.item;
  let parts: Sect[], round: number | null = null, name = str(mine?.name).trim();
  if (n !== null) { const r = await roundOf(db, me, ws, asset, n); parts = fromRound(r.body); round = r.round; name ||= str(r.body?.name).trim(); }
  else {
    if (!mine) throw new Err(404, 'not_found', 'ไม่พบผลงานนี้ หรือยังบันทึกไม่เสร็จ ลองใหม่อีกครั้ง');
    if (['agent', 'flow'].includes(mine.kind)) throw new Err(400, 'kind', 'ชิ้นนี้ส่งออกเป็นเอกสารไม่ได้');
    parts = fromScreen(mine.body);
    // ฉบับที่ใช้อยู่ตรงกับรอบไหนที่เก็บไว้ · ไม่ตรงสักรอบก็บอกตามจริง ไม่เดา
    const rows = (await db.query('select r.round, r.body from eco_outcomes o join eco_outcome_rounds r on r.outcome_id = o.id where o.workspace_id = $1 and o.asset_id = $2 order by r.round desc limit 50', [at.id, asset])).rows;
    const hit = rows.find((r) => same(fromRound(r.body), parts)); if (hit) { round = hit.round; parts = fromRound(hit.body).map((s, i) => ({ ...s, by: parts[i].by })); }
  }
  parts = parts.map((s) => ({ title: clean(s.title).replace(/\s+/g, ' ').trim(), by: clean(s.by).replace(/\s+/g, ' ').trim(), points: s.points.map(clean) })).filter((s) => s.title || s.points.some((p) => p.trim()));
  if (!parts.length) throw new Err(400, 'empty', 'ผลงานนี้ยังไม่มีเนื้อหาให้ส่งออก');
  let size = 0, lines = parts.length; for (const s of parts) { size += s.title.length + s.by.length; for (const p of s.points) { size += p.length; lines += p.split('\n').length; } }
  if (size > MAX || lines > ROWS) throw new Err(413, 'too_big', 'ผลงานนี้ยาวเกินไปสำหรับ PDF และ PowerPoint · ดาวน์โหลดเป็น .md แทน');
  return { name: clean(name).replace(/\s+/g, ' ').trim().slice(0, 120) || 'ผลงาน', label: round ? 'รอบ ' + round : 'ฉบับปัจจุบัน', round, asset, space: at.name, at: new Date(), parts: parts.map((s) => ({ title: s.title, by: s.by, blocks: untwin(s.title, blocks(s.points)) })) };
}
export const fileName = (d: Doc, ext: string) => (d.name.replace(/[^\p{L}\p{M}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'ผลงาน') + (d.round ? ' รอบ ' + d.round : '') + '.' + ext;
export const day = (d: Date) => d.toLocaleDateString('th-TH', { dateStyle: 'long', timeZone: 'Asia/Bangkok' });
