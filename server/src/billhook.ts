// บิลที่แอปส่งเข้า Webhook ของ Subscription: เก็บแค่ชื่อ ยอด สกุล วันที่ สถานะ · ไม่เก็บเนื้อ payload และไม่ลง eco_source_items (สมาชิกและ AI อ่านได้)
import { createHash } from 'node:crypto';
import { Err } from './space.ts';
import { nameKey, monthStart, type Db } from './receipts.ts';

const bad = (say: string) => new Err(400, 'bad', say);
export async function takeBill(db: Db, s: { id: string; account_id: string }, raw: string, now = new Date()) {
  let b: any; try { b = JSON.parse(raw); } catch { throw bad('ต้องเป็น JSON'); }
  const name = typeof b?.app === 'string' ? b.app.replace(/[\0-\x1f]/g, ' ').trim().slice(0, 80) : '', nk = nameKey(name); if (!nk) throw bad('ใส่ชื่อแอปใน app');
  const sig = b.status ?? 'paid'; if (!['paid', 'due', 'failed'].includes(sig)) throw bad('status ต้องเป็น paid, due หรือ failed');
  const none = b.amount == null || b.amount === '', amount = none ? null : Math.round(Number(b.amount) * 100) / 100, currency = none ? null : String(b.currency ?? '').toUpperCase();
  if (!none && !(amount! > 0 && amount! <= 10_000_000)) throw bad('amount ต้องเป็นตัวเลขมากกว่า 0');
  if (!none && currency !== 'THB' && currency !== 'USD') throw bad('currency ต้องเป็น THB หรือ USD');
  const at = b.date == null ? now : new Date(String(b.date)); if (!(+at >= +monthStart(now, 3) && +at <= +now + 86_400_000)) throw bad('date ต้องอยู่ใน 3 เดือนล่าสุด');
  const due = String(b.due ?? ''); if (due && !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(due)) throw bad('due ต้องเป็น YYYY-MM-DD');
  const card = /^\d{4}$/.test(String(b.card ?? '')) ? '•••• ' + b.card : '', ref = String(b.ref ?? '').slice(0, 40);
  // เจ้าเดียวกับที่อ่านจากอีเมลให้รวมแถว
  const known = (await db.query("select vendor_key from eco_receipts where account_id = $1 and split_part(vendor_key, '@', 1) = $2 order by paid_at desc limit 1", [s.account_id, nk])).rows[0]?.vendor_key;
  // ส่งซ้ำ (ref เดิม หรือเนื้อหาเดิมในวันเดียวกัน) = แถวเดิม
  const id = 'wh-' + createHash('sha256').update([nk, sig, ref || [amount, currency, b.date == null ? now.toISOString().slice(0, 10) : at.toISOString()].join('|')].join('|')).digest('hex').slice(0, 40);
  await db.query(`insert into eco_receipts (source_id, msg_id, account_id, kind, vendor, vendor_key, amount, currency, paid_at, skip, sig, monthly, pay_with, due_on, ref, v) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,2) on conflict (source_id, msg_id) do nothing`,
    [s.id, id, s.account_id, sig === 'paid' ? 'receipt' : 'invoice', name, known ?? (nk + '@webhook').slice(0, 200), amount, currency, at, none ? 'amount' : '', sig, b.monthly === true, card, due, ref.trim().toUpperCase()]);
  await db.query("update eco_sources set status = 'ok', last_at = now(), last_error = null where id = $1", [s.id]);
  await db.query('delete from eco_receipts where source_id = $1 and paid_at < $2', [s.id, monthStart(now, 3)]);
}
