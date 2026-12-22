// เพิ่งเข้าสู่ระบบด้วยรหัสผ่านหรือ Google ภายใน 5 นาทีไหม · ใช้ยืนยันตัวตนก่อนรีเซ็ต Passcode ยาม
import { cookies } from 'next/headers';
import { createHash } from 'node:crypto';
import { json, guard } from '@/lib/http';
import { one } from '@/lib/db';
export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res; const t = (await cookies()).get('eco_s')?.value ?? '';
  const s = await one("select created_at > now() - interval '5 minutes' as fresh from eco_user_sessions where token_hash = $1", [createHash('sha256').update(t).digest('hex')]);
  return json({ fresh: !!s?.fresh });
}
