export const maxDuration = 30;
// อ่านเนื้อหาจากลิงก์ที่ผู้ใช้ใส่ใน Pool หรือข้อมูลของ Agent · เฉพาะ https สาธารณะ (กันที่อยู่ภายในใน fetchsafe)
import { json, guard, body, run } from '@/lib/http';
import { readUrl } from '@/lib/fetchsafe';
import { Err } from '@/server/src/space';
export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const url = String((await body(req)).url ?? '').trim(); if (!url || url.length > 2000) throw new Err(400, 'url', 'ลิงก์ไม่ถูกต้อง');
  let r; try { r = await readUrl(url); } catch (e: any) { throw new Err(422, 'read', e?.message || 'อ่านลิงก์นี้ไม่ได้'); }
  if (!r.text.trim()) throw new Err(422, 'empty', 'หน้านี้ไม่มีข้อความให้อ่าน'); return json(r);
});
