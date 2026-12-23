// ข้อมูลทุก Workspace ของบัญชี + เลขรุ่น + แพ็กเกจและ credits จริง
// บันทึก: { put, del, cur, spaces: { [id]: { base, data } } } · รุ่นไม่ตรงได้ conflicts กลับไป ไม่เขียนทับ
import { json, guard, run } from '@/lib/http';
import { db, one } from '@/lib/db';
import { loadState, saveState, saveOld } from '@/server/src/state';
export const GET = (req: Request) => run(async () => {
  const g = await guard(req); if (g.res) return g.res; const u = g.user, lite = new URL(req.url).searchParams.has('lite'), s = lite ? { data: null, vers: {}, shared: [] } : await loadState(db, u.id);
  const p = await one('select credits from eco_plans where id = $1', [u.plan]);
  return json({ ...s, plan: u.plan, creditsLeft: u.credits_left, planCredits: p?.credits ?? 0, email: u.email, name: u.name, trusted: u.trusted });
});
const save = (req: Request) => run(async () => {
  const g = await guard(req, true); if (g.res) return g.res;
  const text = await req.text(); if (text.length > 6_000_000) return json({ error: 'too_big', say: 'ข้อมูลใหญ่เกินไป' }, 413);
  let b: any; try { b = JSON.parse(text); } catch { return json({ error: 'bad_json', say: 'ข้อมูลไม่สมบูรณ์' }, 400); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return json({ error: 'bad_request', say: 'รูปแบบข้อมูลไม่ถูกต้อง' }, 400);
  return json(b.data && typeof b.data === 'object' ? await saveOld(db, g.user.id, b.data, b.vers && typeof b.vers === 'object' ? b.vers : {}) : await saveState(db, g.user.id, b));
});
export { save as PUT, save as POST };
