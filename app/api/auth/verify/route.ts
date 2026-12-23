// ยืนยันอีเมลจากลิงก์ · ตอบจำนวน credits ที่ได้จริง
import { json, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { sameOrigin } from '@/lib/auth';
import { limit, ipOf, verifyLink } from '@/server/src/account';
export const POST = (req: Request) => run(async () => {
  if (!(await sameOrigin(req))) return json({ error: 'origin', say: 'คำขอไม่ได้มาจากเว็บนี้' }, 403);
  await limit(db, 'link', ipOf(req.headers), 30, 3600); return json({ ok: true, ...(await verifyLink(db, (await body(req)).token, process.env.OWNER_EMAIL)) });
});
