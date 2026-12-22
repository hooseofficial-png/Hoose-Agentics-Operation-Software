// หน้าที่มีข้อมูลของ HOOSE: เฉพาะบัญชีเจ้าของที่ล็อกอินแล้ว
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { json, guard } from '@/lib/http';
export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const g = await guard(req); if (g.res) return g.res; if (g.user.plan !== 'owner') return json({ error: 'owner' }, 403);
  const { name } = await params; if (!/^[A-Za-z]{1,30}$/.test(name)) return json({ error: 'not_found' }, 404);
  try { return json(JSON.parse(await readFile(join(process.cwd(), 'private/proto', name + '.json'), 'utf8'))); } catch { return json({ error: 'not_found' }, 404); }
}
