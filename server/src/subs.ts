// ค่าระบบรายเดือนของบัญชี · ทุกคำสั่งผูก account_id · ไม่แปลงสกุลเงิน (ไม่มีอัตราแลกเปลี่ยนจริงให้ใช้)
import { Err } from './space.ts';
import { receiptsOf, nameKey } from './receipts.ts';
type Db = { query: (sql: string, p?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }> };
type Pool = Db & { connect: () => Promise<Db & { release: () => void }> };
const MAX = 100, ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bad = (say: string) => new Err(400, 'bad', say);
export const thisMonth = (now = new Date()) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Bangkok', month: 'numeric' }).format(now));

function clean(b: any) {
  const name = typeof b?.name === 'string' ? b.name.trim() : '', amount = Math.round(Number(b?.amount) * 100) / 100, url = typeof b?.url === 'string' ? b.url.trim() : '';
  if (!name || name.length > 80) throw bad('ใส่ชื่อระบบ ไม่เกิน 80 ตัวอักษร');
  if (!(amount > 0 && amount <= 10_000_000)) throw bad('ใส่ยอดเงินมากกว่า 0 และไม่เกิน 10,000,000');
  if (b.currency !== 'THB' && b.currency !== 'USD') throw bad('เลือกสกุลเงินบาทหรือดอลลาร์');
  if (b.period !== 'month' && b.period !== 'year') throw bad('เลือกว่าจ่ายรายเดือนหรือรายปี');
  const due = b.period === 'year' ? Number(b.due_month) : null;
  if (due !== null && !(Number.isInteger(due) && due >= 1 && due <= 12)) throw bad('รายปีต้องเลือกเดือนที่เรียกเก็บ');
  if (url && (!/^https:\/\/[^\s]+$/.test(url) || url.length > 300)) throw bad('ลิงก์ต้องขึ้นต้นด้วย https://');
  return [name, amount, b.currency, b.period, due, url];
}

export async function listSubs(db: Db, uid: string, now = new Date()) {
  const month = thisMonth(now), auto = await receiptsOf(db, uid, now);
  const rows = (await db.query('select id, name, amount::float8 as amount, currency, period, due_month, url from eco_subscriptions where account_id = $1 order by created_at, id', [uid])).rows;
  // เจ้าที่นับจากใบเสร็จแล้ว ไม่นับซ้ำจากที่จดเอง
  const items = rows.map((r) => { const byMail = auto.names.has(nameKey(r.name)); return { ...r, by_mail: byMail, due: !byMail && (r.period === 'month' || r.due_month === month) }; });
  const total: Record<string, number> = { THB: Math.round((auto.paid.THB + auto.expected.THB) * 100) / 100, USD: Math.round((auto.paid.USD + auto.expected.USD) * 100) / 100 };
  for (const r of items) if (r.due) total[r.currency] = Math.round((total[r.currency] + r.amount) * 100) / 100;
  const boxes = (await db.query("select id, name, status, last_at, last_error from eco_sources where account_id = $1 and app = 'gmail' and kind = 'oauth' order by created_at", [uid])).rows, { names: _, ...rest } = auto;
  return { month, items, total, boxes, ...rest };
}

// มี id = แก้รายการเดิม · ไม่มี = เพิ่มใหม่
export async function saveSub(db: Pool, uid: string, b: any) {
  const v = clean(b);
  if (b.id) {
    if (!ID.test(String(b.id))) throw new Err(404, 'none', 'ไม่พบรายการนี้');
    const r = await db.query('update eco_subscriptions set name = $3, amount = $4, currency = $5, period = $6, due_month = $7, url = $8 where id = $1 and account_id = $2', [b.id, uid, ...v]);
    if (!r.rowCount) throw new Err(404, 'none', 'ไม่พบรายการนี้');
  } else {
    // ล็อกต่อบัญชีก่อนนับ: กดพร้อมกันสองครั้งต้องไม่เกินเพดาน
    const c = await db.connect();
    try {
      await c.query('begin'); await c.query('select pg_advisory_xact_lock(hashtext($1), hashtext($2))', ['eco_subs', uid]);
      if ((await c.query('select count(*)::int as n from eco_subscriptions where account_id = $1', [uid])).rows[0].n >= MAX) throw new Err(409, 'full', 'จดได้สูงสุด ' + MAX + ' รายการ');
      await c.query('insert into eco_subscriptions (account_id, name, amount, currency, period, due_month, url) values ($1,$2,$3,$4,$5,$6,$7)', [uid, ...v]);
      await c.query('commit');
    } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
  }
  return listSubs(db, uid);
}

export async function dropSub(db: Db, uid: string, id: string | null) {
  if (!ID.test(String(id)) || !(await db.query('delete from eco_subscriptions where id = $1 and account_id = $2', [id, uid])).rowCount) throw new Err(404, 'none', 'ไม่พบรายการนี้');
  return listSubs(db, uid);
}
