// ไฟล์จริงของ Workspace: ตรวจชนิดจากเนื้อไฟล์ เข้ารหัสก่อนเก็บ และส่งให้ Claude อ่านได้เฉพาะคนใน Workspace นั้น
import { sealBytes, openBytes } from '../../lib/seal.ts';
import { Err, spaceOf, editOf, type Q, type Space } from './space.ts';
import type { File as AiFile } from './brain.ts';
export const MAX = 4 * 1024 * 1024, QUOTA = 100 * 1024 * 1024, COUNT = 300, AI_MAX = 12 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const id = (v: unknown) => { if (typeof v !== 'string' || !UUID.test(v)) throw new Err(400, 'id', 'รหัสไฟล์ไม่ถูกต้อง'); return v.toLowerCase(); };
const COLS = 'id, name, kind, size, created_at';
// คนที่เปิดไฟล์นี้ได้: เจ้าของ Workspace หรือสมาชิกที่เข้าร่วม
const CAN = '(f.account_id = $1 or exists (select 1 from eco_party_members m where m.owner_id = f.account_id and m.space_id = f.space_id and m.member_id = $1))';
const EDIT = CAN.replace('m.member_id = $1', "m.member_id = $1 and m.role = 'edit'");

// ชนิดไฟล์ดูจากเนื้อจริง ไม่เชื่อนามสกุล · ข้อความต้องอ่านออกเป็น UTF-8 หรือภาษาไทยแบบเก่า (windows-874)
export function read(b: Buffer): { kind: 'pdf' | 'text'; body: Buffer } {
  if (b.subarray(0, 1024).includes('%PDF-')) {
    const at = b.indexOf('%PDF-'), pdf = at ? b.subarray(at) : b;
    if (pdf.includes('/Encrypt')) throw new Err(415, 'locked_pdf', 'PDF นี้ติดรหัสหรือล็อกไว้ ปลดล็อกแล้วอัปโหลดใหม่');
    if (!pdf.subarray(-2048).includes('%%EOF')) throw new Err(415, 'broken_pdf', 'PDF นี้ไม่สมบูรณ์ ลองบันทึกใหม่แล้วอัปโหลดอีกครั้ง');
    return { kind: 'pdf', body: pdf };
  }
  const no = () => new Err(415, 'type', 'รองรับเฉพาะ PDF และไฟล์ข้อความ (TXT, MD, CSV, JSON) · ไฟล์ Word หรือ Excel ให้บันทึกเป็น PDF ก่อน');
  if (b.includes(0)) throw no(); let t: string;
  try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = new TextDecoder('windows-874').decode(b); if (/[\u0080-\u009f\ufffd]/.test(t)) throw no(); }
  if (/[\u0001-\u0008\u000e-\u001a]/.test(t)) throw no(); if (!t.trim()) throw new Err(400, 'empty', 'ไฟล์นี้ว่างเปล่า');
  return { kind: 'text', body: Buffer.from(t, 'utf8') };
}
export async function putFile(db: Q, me: string, ws: unknown, name: unknown, raw: Buffer) {
  const s = await editOf(db, me, ws), n = String(name ?? '').replace(/[\u0000-\u001f\\/]/g, ' ').trim().slice(0, 120);
  if (!n) throw new Err(400, 'name', 'ไฟล์ต้องมีชื่อ'); if (!raw.length) throw new Err(400, 'empty', 'ไฟล์นี้ว่างเปล่า'); if (raw.length > MAX) throw new Err(413, 'too_big', 'ไฟล์ใหญ่เกิน 4 MB');
  const f = read(raw); if (f.body.length > MAX) throw new Err(413, 'too_big', 'ไฟล์ใหญ่เกิน 4 MB');
  // นับพื้นที่และเพิ่มในคำสั่งเดียว
  const r = (await db.query(`with u as (select count(*) n, coalesce(sum(size), 0) b from eco_files where account_id = $1)
    insert into eco_files (account_id, space_id, uploaded_by, name, kind, size, body) select $1,$2,$3,$4,$5,$6::int,$7 from u where u.n < ${COUNT} and u.b + $6::int <= ${QUOTA} returning ${COLS}`, [s.owner, s.space, me, n, f.kind, f.body.length, sealBytes(f.body, s.owner)])).rows[0];
  if (!r) throw new Err(507, 'full', 'พื้นที่เก็บไฟล์เต็ม (100 MB หรือ 300 ไฟล์ต่อบัญชี) ลบไฟล์เก่าก่อน'); return r;
}
export async function listFiles(db: Q, me: string, ws: unknown) { const s = await spaceOf(db, me, ws); return (await db.query(`select ${COLS} from eco_files where account_id = $1 and space_id = $2 order by created_at desc`, [s.owner, s.space])).rows; }
export async function getFile(db: Q, me: string, fid: unknown) {
  const r = (await db.query(`select f.* from eco_files f where f.id = $2 and ${CAN}`, [me, id(fid)])).rows[0]; if (!r) throw new Err(404, 'not_found', 'ไม่พบไฟล์นี้');
  return { id: r.id, owner: r.account_id as string, space: r.space_id as string, name: r.name, kind: r.kind as 'pdf' | 'text', size: r.size, body: openBytes(r.body, r.account_id) };
}
export async function delFile(db: Q, me: string, fid: unknown) { const r = (await db.query(`delete from eco_files f where f.id = $2 and ${EDIT} returning f.id`, [me, id(fid)])).rows[0]; if (!r) throw new Err(404, 'not_found', 'ไม่พบไฟล์นี้'); return { ok: true, id: r.id }; }

// แหล่งอ้างอิงที่ส่งให้ Claude: { ref, id } = ไฟล์ที่เก็บไว้ · { ref, name, text } = โน้ตหรือข้อความในหน้าจอ
export async function forAi(db: Q, me: string, list: unknown, at?: Space): Promise<AiFile[]> {
  if (list === undefined || list === null) return []; if (!Array.isArray(list)) throw new Err(400, 'files', 'รายการไฟล์ไม่ถูกต้อง'); if (list.length > 10) throw new Err(413, 'files', 'อ่านได้ครั้งละไม่เกิน 10 ไฟล์');
  let size = 0; const out: AiFile[] = [];
  for (const [i, x] of list.entries()) {
    const ref = Number.isInteger(x?.ref) && x.ref > 0 && x.ref < 100 ? x.ref : i + 1;
    if (x?.id) { const f = await getFile(db, me, x.id); if (at && (f.owner !== at.owner || f.space !== at.space)) throw new Err(404, 'not_found', 'ไฟล์นี้ไม่ได้อยู่ใน Workspace ที่สั่งงาน'); size += f.size; out.push(f.kind === 'pdf' ? { ref, name: f.name, pdf: f.body.toString('base64') } : { ref, name: f.name, text: f.body.toString('utf8') }); }
    else { const text = typeof x?.text === 'string' ? x.text.trim() : ''; if (!text) throw new Err(400, 'files', 'มีแหล่งอ้างอิงที่ไม่มีเนื้อหา'); size += Buffer.byteLength(text); out.push({ ref, name: String(x.name ?? 'โน้ต').slice(0, 120), text }); }
    if (size > AI_MAX) throw new Err(413, 'files', 'ไฟล์รวมกันใหญ่เกินไป ลองเลือกน้อยลง');
  }
  return out;
}
