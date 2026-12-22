export const maxDuration = 60;
// เฉพาะบัญชีเจ้าของ: ตรวจว่าต่อ Claude ได้จริง แล้วเปิดหรือปิด AI ทั้งระบบ
import { json, guard, body } from '@/lib/http';
import { db, one } from '@/lib/db';
import { health } from '@/server/src/brain';
export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res; if (g.user.plan !== 'owner') return json({ error: 'owner' }, 403);
  const h = await health(db, process.env as any).catch(() => null), s = await one('select enabled, month_cap_usd from eco_ai_settings');
  const spent = await one("select coalesce(sum(coalesce(cost_usd, held_usd)),0)::float as usd from eco_ai_calls where at >= date_trunc('month', now())");
  return json({ health: h, settings: s, spentUsd: spent?.usd ?? 0 });
}
export async function POST(req: Request) {
  const g = await guard(req, true); if (g.res) return g.res; if (g.user.plan !== 'owner') return json({ error: 'owner' }, 403);
  const b = await body(req); if (typeof b.enabled === 'boolean') await db.query('update eco_ai_settings set enabled = $1', [b.enabled]);
  if (typeof b.cap === 'number' && b.cap >= 0 && b.cap <= 5000) await db.query('update eco_ai_settings set month_cap_usd = $1', [b.cap]);
  return json({ ok: true });
}
