export const maxDuration = 60;
// ไฟล์จริงของ Workspace · POST ?ws=&name= ส่งเนื้อไฟล์ตรง ๆ (ไม่เกิน 4 MB) · GET ?ws= รายการ
import { json, guard, run } from '@/lib/http';
import { db } from '@/lib/db';
import { canSeal } from '@/lib/seal';
import { putFile, listFiles, MAX } from '@/server/src/files';
import { Err } from '@/server/src/space';
export const GET = (req: Request) => run(async () => { const g = await guard(req); if (g.res) return g.res; return json(await listFiles(db, g.user.id, new URL(req.url).searchParams.get('ws'))); });
export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; if (!g.user.trusted) throw new Err(403, 'verify', 'ยืนยันอีเมลก่อน แล้วจึงอัปโหลดไฟล์ได้'); if (!canSeal()) throw new Err(503, 'seal', 'ระบบเก็บไฟล์ยังไม่พร้อม');
  if (Number(req.headers.get('content-length') ?? 0) > MAX) throw new Err(413, 'too_big', 'ไฟล์ใหญ่เกิน 4 MB');
  const q = new URL(req.url).searchParams; return json(await putFile(db, g.user.id, q.get('ws'), q.get('name'), Buffer.from(await req.arrayBuffer())), 201);
});
