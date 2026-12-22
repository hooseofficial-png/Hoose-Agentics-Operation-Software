// ปลายทาง Webhook สาธารณะ: LINE OA, n8n หรือระบบอื่นส่งข้อมูลเข้ามาที่นี่ · token ใน URL คือกุญแจ
import { json } from '@/lib/http';
import { db, one } from '@/lib/db';
type P = { params: Promise<{ token: string }> };
export async function POST(req: Request, { params }: P) {
  const { token } = await params; if (!/^[\w-]{20,64}$/.test(token)) return json({ error: 'not_found' }, 404);
  const s = await one('select id from eco_sources where token = $1 and kind = $2', [token, 'webhook']); if (!s) return json({ error: 'not_found' }, 404);
  const recent = await one("select count(*)::int n from eco_source_items where source_id = $1 and at > now() - interval '1 minute'", [s.id]); if (recent.n >= 60) return json({ error: 'slow_down' }, 429);
  const text = (await req.text()).slice(0, 50_000); if (!text.trim()) return json({ error: 'empty' }, 400);
  let title = 'ข้อมูลเข้า', body = text; try { const j = JSON.parse(text); title = String(j.title ?? j.events?.[0]?.message?.text ?? j.text ?? j.event ?? j.type ?? j.events?.[0]?.type ?? title).slice(0, 120); body = flat(j).join('\n'); } catch {}
  await db.query('insert into eco_source_items (source_id, title, body) values ($1,$2,$3)', [s.id, title, body]);
  await db.query("update eco_sources set status = 'ok', last_at = now() where id = $1", [s.id]);
  await db.query('delete from eco_source_items where source_id = $1 and id not in (select id from eco_source_items where source_id = $1 order by at desc limit 200)', [s.id]);
  return json({ ok: true });
}
export async function GET() { return json({ ok: true, info: 'ส่งข้อมูลด้วย POST' }); }
// JSON ซ้อนกันให้อ่านง่าย: แต่ละบรรทัดเป็น ชื่อ: ค่า
function flat(x: any, pre = '', out: string[] = []): string[] { if (out.length > 300) return out; if (x && typeof x === 'object') { for (const [k, v] of Object.entries(x)) flat(v, pre ? pre + '.' + k : k, out); } else out.push((pre ? pre + ': ' : '') + String(x).slice(0, 500)); return out; }
