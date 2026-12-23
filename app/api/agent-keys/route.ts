export const maxDuration = 30;
// Import Agent ด้วย API key จาก GHOLA · POST {ws,key} ตรวจกับ GHOLA แล้วเก็บแบบเข้ารหัส · DELETE ?ws&id เลิกเชื่อม · ไม่เคยส่ง key กลับ
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { limit } from '@/server/src/account';
import { addKey, dropKey } from '@/server/src/agentkeys';
export const POST = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; await limit(db, 'agentkey', g.user.id, 15, 600, 'ลอง key ถี่เกินไป รอ 10 นาทีแล้วลองใหม่'); return json(await addKey(db, process.env, g.user.id, await body(req))); });
export const DELETE = (req: Request) => run(async () => { const g = await guard(req, true); if (g.res) return g.res; const q = new URL(req.url).searchParams; return json(await dropKey(db, g.user.id, q.get('ws'), q.get('id'))); });
