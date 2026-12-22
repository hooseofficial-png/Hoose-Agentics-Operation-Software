// เพิ่งเข้าสู่ระบบด้วยรหัสผ่านหรือ Google ภายใน 5 นาทีไหม · ใช้ยืนยันตัวตนก่อนรีเซ็ต Passcode ยาม
import { json, guard } from '@/lib/http';
import { isFresh } from '@/lib/auth';
export async function GET(req: Request) { const g = await guard(req); if (g.res) return g.res; return json({ fresh: await isFresh() }); }
