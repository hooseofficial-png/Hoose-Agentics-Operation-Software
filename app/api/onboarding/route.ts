// หน้าเริ่มใช้งาน · GET สถานะของตัวเอง · PATCH บันทึกคำตอบ
// 200 · 400 ข้อมูลผิด · 401 ยังไม่เข้าสู่ระบบ · 403 มาจากเว็บอื่น · 429 ถี่เกิน
import { cookies } from 'next/headers';
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { limit } from '@/server/src/account';
import { onboarding, saveProfile } from '@/server/src/profile';
import { mailReady } from '@/server/src/mail';
export const dynamic = 'force-dynamic';
export const GET = (req: Request) => run(async () => {
  const g = await guard(req); if (g.res) return g.res;
  const invite = (await cookies()).get('eco_join')?.value;
  return json({ ...(await onboarding(db, g.user.id)), mail: mailReady(process.env as any), ...(invite && /^[A-Z0-9]{6,8}$/.test(invite) ? { invite } : {}) });
});
export const PATCH = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res;
  await limit(db, 'profile', g.user.id, 60, 600); await saveProfile(db, g.user.id, await body(req)); return json({ ok: true });
});
