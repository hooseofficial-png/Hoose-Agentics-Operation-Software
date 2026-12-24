// ที่อยู่ Webhook บิลของบัญชีนี้ (สร้างครั้งแรกที่ขอ) · POST {ws}
import { randomBytes } from 'node:crypto';
import { json, guard, body, run } from '@/lib/http';
import { db, one } from '@/lib/db';
import { spaceOf } from '@/server/src/space';
export const POST = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; const w = String((await body(req)).ws ?? ''); await spaceOf(db, g.user.id, w);
  const s = await one("select token from eco_sources where account_id = $1 and app = 'billing' and kind = 'webhook' order by created_at limit 1", [g.user.id])
    ?? await one("insert into eco_sources (account_id, workspace_id, kind, app, name, token, status) values ($1,$2,'webhook','billing','Webhook บิล',$3,'wait') returning token", [g.user.id, w, randomBytes(24).toString('base64url')]);
  return json({ path: '/api/hook/' + s.token });
});
