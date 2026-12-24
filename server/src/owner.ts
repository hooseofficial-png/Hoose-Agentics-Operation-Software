// สิทธิ์เจ้าของของ QUARK คิดใหม่ทุกคำขอจากรายชื่อฝั่ง server (OWNER_EMAIL คั่นหลายอีเมลด้วย ,) + อีเมลที่ยืนยันแล้ว
// ไม่เชื่อค่า 'owner' ที่ค้างใน eco_accounts และไม่เขียนค่านั้นเพิ่ม เพราะตารางนี้ใช้ร่วมกับแอปอื่น
import type { Q } from './space.ts';
export const listed = (email: string, raw = process.env.OWNER_EMAIL) => (raw ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean).includes(email.trim().toLowerCase());
// แพ็กเกจที่ QUARK ใช้จริง · บัญชีที่ค่าในฐานเป็น 'owner' แต่ไม่อยู่ในรายชื่อ ไม่รู้แพ็กเกจเดิม จึงได้สิทธิ์เท่า free
export const effective = (a: { plan: string; email?: string | null; verified?: boolean | null }, raw?: string) =>
  a.verified && a.email && listed(a.email, raw) ? 'owner' : a.plan === 'owner' ? 'free' : a.plan;
export async function planOf(db: Q, accountId: string, raw?: string): Promise<string | null> {
  const a = (await db.query('select a.plan, u.email, u.verified_at is not null as verified from eco_accounts a left join eco_users u on u.id = a.id where a.id = $1', [accountId])).rows[0];
  return a ? effective(a, raw) : null;
}
