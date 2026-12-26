// ทางเข้าเดียวของคำสั่งเจ้าของ: session + อยู่ในรายชื่อเจ้าของ + (เมื่อเขียน) passkey ที่ผูกกับคำสั่งและข้อมูลชุดนั้น
import { db } from './db';
import { guard, json, body } from './http';
import { prove, siteOf } from '@/server/src/ownerkey';
import type { User } from './auth';
const no = () => json({ error: 'owner', say: 'เฉพาะเจ้าของระบบ' }, 403);
export async function ownerOnly(req: Request, write = false): Promise<{ res: Response; user?: undefined } | { res?: undefined; user: User }> { const g = await guard(req, write); return g.res ? { res: g.res } : g.user.plan !== 'owner' ? { res: no() } : { user: g.user }; }
/** ใช้กับทุก endpoint ที่เจ้าของเขียน · ต้องอ่านข้อมูลจาก b ที่คืนมา เพราะเป็นชุดที่ passkey ยืนยันแล้ว */
export async function ownerDoes(req: Request): Promise<{ res: Response; user?: undefined; b?: undefined } | { res?: undefined; user: User; b: any }> {
  const g = await ownerOnly(req, true); if (g.res) return { res: g.res }; const b = await body(req);
  await prove(db, { me: g.user.id, site: siteOf(req.headers.get('host')), act: req.method + ' ' + new URL(req.url).pathname, args: b, proof: req.headers.get('x-owner-proof') });
  return { user: g.user, b };
}
