// สมาชิกจริงของ Workspace · POST {ws,page} = ยังเปิดหน้านี้อยู่ · PUT {ws,role,fresh?} ลิงก์เชิญ · PATCH {ws,member,role} · DELETE ?ws&member
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { beat, team, setLink, setRole, out } from '@/server/src/members';
export const dynamic = 'force-dynamic';
export const GET = (req: Request) => run(async () => { const g = await guard(req); if (g.res) return g.res; return json(await team(db, g.user.id, new URL(req.url).searchParams.get('ws'))); });
export const POST = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; return json(await beat(db, g.user.id, await body(req))); });
export const PUT = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; return json(await setLink(db, g.user.id, await body(req))); });
export const PATCH = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; return json(await setRole(db, g.user.id, await body(req))); });
export const DELETE = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; const q = new URL(req.url).searchParams; return json(await out(db, g.user.id, q.get('ws'), q.get('member'))); });
