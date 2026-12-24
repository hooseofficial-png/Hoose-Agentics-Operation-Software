// ค่าระบบรายเดือนของบัญชี · ทุกยอดมาจากใบเสร็จที่ระบบอ่านเอง ไม่มีการจดเอง (ตาราง eco_subscriptions เดิมยังอยู่ แต่ไม่อ่านแล้ว) · ทุกคำสั่งผูก account_id · ไม่แปลงสกุลเงิน (ไม่มีอัตราแลกเปลี่ยนจริงให้ใช้)
import { receiptsOf } from './receipts.ts';
type Db = { query: (sql: string, p?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }> };
export const thisMonth = (now = new Date()) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Bangkok', month: 'numeric' }).format(now));

export async function listSubs(db: Db, uid: string, now = new Date()) {
  const month = thisMonth(now), auto = await receiptsOf(db, uid, now);
  const total: Record<string, number> = { THB: Math.round((auto.paid.THB + auto.expected.THB + auto.owed.THB) * 100) / 100, USD: Math.round((auto.paid.USD + auto.expected.USD + auto.owed.USD) * 100) / 100 };
  const boxes = (await db.query("select id, name, status, last_at, last_error from eco_sources where account_id = $1 and app = 'gmail' and kind = 'oauth' order by created_at", [uid])).rows;
  return { month, total, boxes, ...auto };
}
