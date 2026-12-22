// เช็กว่า Workspace ร่วมมีคนแก้ไหม (ทุก 5 วินาที) · ส่งเฉพาะอันที่ใหม่กว่าที่เครื่องมี
import { json, guard } from '@/lib/http';
import { joined, hosted, sid } from '@/lib/party';
import { one } from '@/lib/db';
export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res; let have: Record<string, number> = {};
  try { have = JSON.parse(new URL(req.url).searchParams.get('have') ?? '{}'); } catch {}
  const out: any[] = [];
  for (const m of await joined(g.user.id)) { const id = sid(m.owner_id, m.space_id); if (m.data && (m.ver ?? 0) > (have[id] ?? 0)) out.push({ id, name: m.name, data: m.data, ver: m.ver }); }
  for (const h of await hosted(g.user.id)) if ((h.ver ?? 0) > (have[h.space_id] ?? 0)) { const s = await one('select data, ver from eco_shared_space where owner_id = $1 and space_id = $2', [g.user.id, h.space_id]); if (s) out.push({ id: h.space_id, own: true, data: s.data, ver: s.ver }); }
  return json(out);
}
