// สิทธิ์ของผู้ช่วย Mouse: เจ้าของบัญชีเปิดเองจึงเห็นยอด Subscription · ปิดไว้เป็นค่าเริ่มต้น
import { listSubs } from './subs.ts';
import type { Db } from './receipts.ts';
import type { Space } from './space.ts';

export const mouseSees = async (db: Db, uid: string) => !!(await db.query('select 1 from eco_mouse_access where account_id = $1', [uid])).rowCount;
export async function setMouse(db: Db, uid: string, on: boolean) {
  await db.query(on ? 'insert into eco_mouse_access (account_id) values ($1) on conflict (account_id) do nothing' : 'delete from eco_mouse_access where account_id = $1', [uid]);
}
// แชตของ Workspace ที่มีสมาชิกคนอื่น คนอื่นอ่านได้ จึงไม่ส่งยอดให้
export async function mouseSubs(db: Db, uid: string, at: Space, now = new Date()) {
  if (!at.mine || !(await mouseSees(db, uid)) || (await db.query('select 1 from eco_party_members where owner_id = $1 and space_id = $2 limit 1', [at.owner, at.space])).rowCount) return null;
  const r = await listSubs(db, uid, now);
  return { month: r.month, total: r.total, paid: r.paid, expected: r.expected, owed: r.owed, missing: r.missing.map((x) => x.name),
    items: r.vendors.filter((v) => v.on).slice(0, 20).map((v) => ({ name: v.name, state: v.state, ...(v.next ?? v.last), at: undefined })) };
}
