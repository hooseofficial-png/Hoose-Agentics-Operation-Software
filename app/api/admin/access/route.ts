// เฉพาะบัญชีเจ้าของ: เปิดหรือปิดเว็บให้เฉพาะคนที่ได้รับเชิญ และจัดการรายชื่ออีเมล
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { access, setClosed, invite, uninvite } from '@/server/src/access';
const own = async (req: Request, write = false) => { const g = await guard(req, write); return g.res ? { res: g.res } : g.user.plan !== 'owner' ? { res: json({ error: 'owner', say: 'เฉพาะเจ้าของระบบ' }, 403) } : { user: g.user }; };
export const GET = (req: Request) => run(async () => { const g = await own(req); return g.res ?? json(await access(db)); });
export const PATCH = (req: Request) => run(async () => { const g = await own(req, true); if (g.res) return g.res; await setClosed(db, (await body(req)).closed); return json(await access(db)); });
export const POST = (req: Request) => run(async () => { const g = await own(req, true); if (g.res) return g.res; const added = await invite(db, g.user.id, (await body(req)).emails); return json({ added, ...(await access(db)) }, 201); });
export const DELETE = (req: Request) => run(async () => { const g = await own(req, true); if (g.res) return g.res; await uninvite(db, (await body(req)).email); return json(await access(db)); });
