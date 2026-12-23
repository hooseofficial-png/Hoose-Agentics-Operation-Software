import { json, body, run } from '@/lib/http';
import { enter, startSession, sameOrigin } from '@/lib/auth';
export const POST = (req: Request) => run(async () => {
  if (!(await sameOrigin(req))) return json({ error: 'origin', say: 'คำขอไม่ได้มาจากเว็บนี้' }, 403);
  await startSession(await enter(req, await body(req))); return json({ ok: true });
});
