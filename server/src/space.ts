// Workspace ที่ผู้ใช้อ้างถึงเป็นของใคร: ของตัวเอง หรือ Workspace ร่วม (p_…) ที่เข้าร่วมด้วย Party Code
import { createHash } from 'node:crypto';
export type Q = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[]; rowCount?: number | null }> };
export class Err extends Error { status: number; code: string; extra?: object; constructor(status: number, code: string, say: string, extra?: object) { super(say); this.status = status; this.code = code; this.extra = extra; } }
export const sid = (owner: string, space: string) => 'p_' + createHash('sha256').update(owner + ':' + space).digest('hex').slice(0, 12);
export type Space = { owner: string; space: string; mine: boolean };
export async function spaceOf(db: Q, me: string, ws: unknown): Promise<Space> {
  if (typeof ws !== 'string' || !/^[\w-]{1,40}$/.test(ws)) throw new Err(400, 'ws', 'ไม่รู้ว่าเป็น Workspace ไหน');
  if (!ws.startsWith('p_')) return { owner: me, space: ws, mine: true };
  const m = (await db.query('select owner_id, space_id from eco_party_members where member_id = $1', [me])).rows.find((x) => sid(x.owner_id, x.space_id) === ws);
  if (!m) throw new Err(404, 'not_found', 'ไม่พบ Workspace นี้'); return { owner: m.owner_id, space: m.space_id, mine: false };
}
