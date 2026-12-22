// Passcode ยาม · GET ?ws= สถานะ · POST {ws, do: check|set|entry|reset, pin, old, on}
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { isFresh } from '@/lib/auth';
import { guardState, guardDo } from '@/server/src/guard';
export const GET = (req: Request) => run(async () => { const g = await guard(req); if (g.res) return g.res; return json(await guardState(db, g.user.id, new URL(req.url).searchParams.get('ws'))); });
export const POST = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; return json(await guardDo(db, g.user.id, await body(req), await isFresh())); });
