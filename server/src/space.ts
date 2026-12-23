// Workspace ที่ผู้ใช้อ้างถึงเป็นของใคร: ของตัวเอง หรือ Workspace ร่วม (p_…) ที่เข้าร่วมด้วย Party Code
import { createHash } from 'node:crypto';
export type Q = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[]; rowCount?: number | null }> };
export class Err extends Error { status: number; code: string; extra?: object; constructor(status: number, code: string, say: string, extra?: object) { super(say); this.status = status; this.code = code; this.extra = extra; } }
export const sid = (owner: string, space: string) => 'p_' + createHash('sha256').update(owner + ':' + space).digest('hex').slice(0, 12);
// id = รหัสจริงใน eco_workspaces ใช้บันทึกงาน AI ผลงาน และค่าใช้จ่าย
export type Space = { owner: string; space: string; mine: boolean; role: 'owner' | 'edit' | 'view'; id: string; name: string };
const UNKNOWN = () => new Err(404, 'ws_unknown', 'ไม่พบ Workspace นี้ หรือยังบันทึกไม่เสร็จ ลองใหม่อีกครั้ง');
export async function spaceOf(db: Q, me: string, ws: unknown): Promise<Space> {
  if (typeof ws !== 'string' || !/^[\w-]{1,40}$/.test(ws)) throw new Err(400, 'ws', 'ไม่รู้ว่าเป็น Workspace ไหน โหลดหน้าใหม่แล้วลองอีกครั้ง');
  let owner = me, space = ws, role: Space['role'] = 'owner'; const mine = !ws.startsWith('p_');
  if (!mine) { const m = (await db.query('select owner_id, space_id, role from eco_party_members where member_id = $1', [me])).rows.find((x) => sid(x.owner_id, x.space_id) === ws); if (!m) throw UNKNOWN(); owner = m.owner_id; space = m.space_id; role = m.role; }
  const find = async () => (await db.query('select w.id, w.name from eco_space_map m join eco_workspaces w on w.id = m.workspace_id where m.owner_id = $1 and m.space_id = $2 and (m.removed_at is null or not $3)', [owner, space, mine])).rows[0];
  let w = await find();
  // มีในข้อมูลบัญชีแต่ยังไม่ลงทะเบียน (บันทึกจากรุ่นก่อน)
  if (!w) { const l = (await db.query("select l->>'name' as name from eco_app_state s, jsonb_array_elements(s.data->'list') l where s.account_id = $1 and l->>'id' = $2", [owner, space])).rows[0]; if (!l) throw UNKNOWN(); await db.query('select eco_space_register($1,$2,$3)', [owner, space, l.name]); w = await find(); if (!w) throw UNKNOWN(); }
  return { owner, space, mine, role, id: w.id, name: w.name };
}
// ทุกคำสั่งที่เขียนหรือสั่งงานต้องผ่านตัวนี้ · คนที่ได้สิทธิ์ดูอย่างเดียวได้ 403
export const canEdit = (at: Space) => { if (at.role === 'view') throw new Err(403, 'view', 'คุณมีสิทธิ์ดูอย่างเดียวใน Workspace นี้ ขอสิทธิ์แก้ไขจากเจ้าของ'); return at; };
export const editOf = async (db: Q, me: string, ws: unknown) => canEdit(await spaceOf(db, me, ws));
// คำขอที่ไม่บอก Workspace (หน้าที่เปิดค้างจากรุ่นก่อน): ใช้ได้เฉพาะเมื่อมีพื้นที่เดียว ห้ามเดาเมื่อมีหลายพื้นที่
export async function spaceOr(db: Q, me: string, ws: unknown): Promise<Space> {
  if (ws != null && ws !== '') return spaceOf(db, me, ws);
  const own = (await db.query("select l->>'id' as id from eco_app_state s, jsonb_array_elements(s.data->'list') l where s.account_id = $1 limit 2", [me])).rows.map((x) => x.id), team = (await db.query('select owner_id, space_id from eco_party_members where member_id = $1 limit 2', [me])).rows.map((x) => sid(x.owner_id, x.space_id)), all = [...own, ...team];
  return spaceOf(db, me, all.length === 1 ? all[0] : undefined);
}
