// เข้าร่วม Workspace ด้วย Party Code
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { limit } from '@/server/src/account';
import { joinSpace } from '@/server/src/state';
export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const code = String((await body(req)).code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  // นับทุกครั้งที่ลอง ไม่ใช่เฉพาะครั้งที่ถูก กันการเดารหัส
  await limit(db, 'party', g.user.id, 10, 600, 'ลองรหัสถี่เกินไป รอ 10 นาทีแล้วลองใหม่'); return json({ ok: true, ...(await joinSpace(db, g.user.id, code)) });
});
