export const maxDuration = 60;
// เรียก agent จากแอปอื่นด้วย API Key · ไม่ใช้ cookie จึงไม่ตรวจ origin และไม่เปิด CORS (ให้เรียกจาก server เท่านั้น)
import { json, body } from '@/lib/http';
import { db } from '@/lib/db';
import { handleKey } from '@/server/src/quasar/api';
const run = async (req: Request) => { const r = await handleKey(db, process.env as any, req.method, req.headers.get('authorization') ?? '', req.method === 'POST' ? await body(req) : {}); return json(r.body, r.status); };
export { run as GET, run as POST };
