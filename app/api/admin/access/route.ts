// เฉพาะบัญชีเจ้าของ: เปิดหรือปิดเว็บให้เฉพาะคนที่ได้รับเชิญ และจัดการรายชื่ออีเมล
import { json, run } from '@/lib/http';
import { ownerOnly, ownerDoes } from '@/lib/owner';
import { db } from '@/lib/db';
import { access, setClosed, invite, uninvite } from '@/server/src/access';
export const GET = (req: Request) => run(async () => { const g = await ownerOnly(req); return g.res ?? json(await access(db)); });
export const PATCH = (req: Request) => run(async () => { const g = await ownerDoes(req); if (g.res) return g.res; await setClosed(db, g.b.closed); return json(await access(db)); });
export const POST = (req: Request) => run(async () => { const g = await ownerDoes(req); if (g.res) return g.res; const added = await invite(db, g.user.id, g.b.emails); return json({ added, ...(await access(db)) }, 201); });
export const DELETE = (req: Request) => run(async () => { const g = await ownerDoes(req); if (g.res) return g.res; await uninvite(db, g.b.email); return json(await access(db)); });
