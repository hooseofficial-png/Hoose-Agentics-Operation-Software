// เปิดหรือลบไฟล์หนึ่งไฟล์ · เฉพาะเจ้าของ Workspace และสมาชิก
import { json, guard, run } from '@/lib/http';
import { db } from '@/lib/db';
import { getFile, delFile } from '@/server/src/files';
type P = { params: Promise<{ id: string }> };
export const GET = (req: Request, { params }: P) => run(async () => {
  const g = await guard(req); if (g.res) return g.res; const f = await getFile(db, g.user.id, (await params).id);
  // ให้ดาวน์โหลดเสมอ ไม่เปิดในโดเมนของแอป กันไฟล์ที่ฝังสคริปต์
  return new Response(new Uint8Array(f.body), { headers: { 'content-type': f.kind === 'pdf' ? 'application/pdf' : 'text/plain; charset=utf-8', 'content-disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(f.name).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16)), 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'private, no-store' } });
});
export const DELETE = (req: Request, { params }: P) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; return json(await delFile(db, g.user.id, (await params).id)); });
