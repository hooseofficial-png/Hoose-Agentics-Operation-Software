// ตั้งรหัสใหม่จากลิงก์ในอีเมล · 410 ลิงก์หมดอายุหรือใช้แล้ว
import { json, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { sameOrigin } from '@/lib/auth';
import { limit, ipOf, resetLink } from '@/server/src/account';
export const POST = (req: Request) => run(async () => {
  if (!(await sameOrigin(req))) return json({ error: 'origin', say: 'คำขอไม่ได้มาจากเว็บนี้' }, 403);
  await limit(db, 'link', ipOf(req.headers), 30, 3600); const b = await body(req);
  await resetLink(db, b.token, b.password, process.env.OWNER_EMAIL); return json({ ok: true });
});
