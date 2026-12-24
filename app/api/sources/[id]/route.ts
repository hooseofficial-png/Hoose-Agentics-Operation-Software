export const maxDuration = 60;
import { json, guard, body, run } from '@/lib/http';
import { db, one } from '@/lib/db';
import { limit } from '@/server/src/account';
import { readUrl } from '@/lib/fetchsafe';
import { pull, disconnect } from '@/lib/connect';
import { setAppAccess } from '@/server/src/pilot';
type P = { params: Promise<{ id: string }> };
const mine = async (id: string, uid: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) ? one('select * from eco_sources where id = $1 and account_id = $2', [id, uid]) : undefined;
// อ่านลิงก์ใหม่ให้ข้อมูลเป็นปัจจุบัน
export async function POST(req: Request, { params }: P) {
  const g = await guard(req, true); if (g.res) return g.res; const { id } = await params, s = await mine(id, g.user.id); if (!s) return json({ error: 'not_found' }, 404);
  if (s.app === 'gmail') { try { await limit(db, 'mail', g.user.id, 120, 3600, 'ตรวจใบเสร็จถี่เกินไป ลองใหม่อีกครั้งในชั่วโมงหน้า'); } catch (e: any) { return json({ error: e.code ?? 'server', say: e.message }, e.status ?? 500); } }
  if (s.kind === 'oauth') { try { const r = await pull(s); return json({ ok: true, chars: r.chars, ...('left' in r ? { left: r.left } : {}) }); } catch (e: any) { return json({ error: e.message ?? 'ดึงข้อมูลไม่ได้' }, 400); } }
  if (s.kind !== 'link') return json({ error: 'kind' }, 400);
  try { const got = await readUrl(s.url); await db.query('insert into eco_source_items (source_id, title, body) values ($1,$2,$3)', [id, got.title, got.text]); await db.query("update eco_sources set status = 'ok', last_at = now(), last_error = null where id = $1", [id]); await db.query('delete from eco_source_items where source_id = $1 and id not in (select id from eco_source_items where source_id = $1 order by at desc limit 20)', [id]); return json({ ok: true, chars: got.text.length }); }
  catch (e: any) { await db.query("update eco_sources set status = 'error', last_error = $2 where id = $1", [id, String(e.message ?? e).slice(0, 200)]); return json({ error: e.message ?? 'อ่านไม่ได้' }, 400); }
}
// สิทธิ์ของเจ้าชมพูในแอปนี้: View หรือ Edit
export const PATCH = (req: Request, { params }: P) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res; await setAppAccess(db, g.user.id, (await params).id, (await body(req)).access); return json({ ok: true });
});
export async function DELETE(req: Request, { params }: P) {
  const g = await guard(req, true); if (g.res) return g.res; const { id } = await params, s = await mine(id, g.user.id); if (!s) return json({ error: 'not_found' }, 404);
  const revoked = s.kind === 'oauth' ? await disconnect(s) : null;
  await db.query('delete from eco_sources where id = $1', [id]); return json({ ok: true, revoked });
}
