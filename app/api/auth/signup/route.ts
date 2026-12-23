// สมัครด้วยอีเมล · 201 สมัครแล้ว · 400 ข้อมูลผิด · 403 ปิดรับสมัคร · 409 มีบัญชีแล้ว · 429 ถี่เกินหรือเต็มโควตาวันนี้
import { json, body, run } from '@/lib/http';
import { join, startSession, sameOrigin } from '@/lib/auth';
import { TERMS } from '@/server/src/account';
export const POST = (req: Request) => run(async () => {
  if (!(await sameOrigin(req))) return json({ error: 'origin', say: 'คำขอไม่ได้มาจากเว็บนี้' }, 403);
  const r = await join(req, await body(req), TERMS); await startSession(r.id); return json({ ok: true, mailed: r.mailed }, 201);
});
