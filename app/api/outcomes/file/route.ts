// ส่งออกผลงานเป็นไฟล์ · ?ws= &asset= &as=pdf|pptx [&round=] · ไม่บอกรอบ = ฉบับที่ใช้อยู่ · ไม่เรียก AI ไม่หัก credits
import { json, guard, run } from '@/lib/http';
import { db } from '@/lib/db';
import { limit } from '@/server/src/account';
import { source, fileName } from '@/server/src/export/source';
import { pdf } from '@/server/src/export/pdf';
import { pptx } from '@/server/src/export/pptx';
export const maxDuration = 60;
const TYPE = { pdf: 'application/pdf', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
export const GET = (req: Request) => run(async () => {
  const g = await guard(req); if (g.res) return g.res; const p = new URL(req.url).searchParams, as = p.get('as');
  if (as !== 'pdf' && as !== 'pptx') return json({ error: 'as', say: 'ส่งออกได้เฉพาะ PDF และ PowerPoint' }, 400);
  await limit(db, 'export', g.user.id, 20, 60, 'ส่งออกถี่เกินไป รอ 1 นาทีแล้วลองใหม่');
  const d = await source(db, g.user.id, p.get('ws'), p.get('asset'), p.get('round')), file = as === 'pdf' ? await pdf(d) : pptx(d);
  return new Response(new Uint8Array(file), { headers: { 'content-type': TYPE[as], 'content-disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(fileName(d, as)).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16)), 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'private, no-store' } });
});
