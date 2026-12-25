// ใครเข้าเว็บได้ตอนปิดให้เฉพาะคนที่ได้รับเชิญ · ตรวจใหม่ทุกคำขอ เอาอีเมลออกแล้วมีผลทันที
import { Err, type Q } from './space.ts';
import { okEmail } from './account.ts';
import { listed } from './owner.ts';
export const SORRY = 'ขออภัย ตอนนี้เปิดเฉพาะทีมงานภายในที่ได้รับเชิญ';
export const closedNow = async (db: Q): Promise<boolean> => (await db.query('select private_mode from eco_auth_settings')).rows[0]?.private_mode ?? true;

// in = เข้าได้ · verify = ได้รับเชิญแต่ยังไม่พิสูจน์ว่าเป็นเจ้าของอีเมล · out = ไม่ได้รับเชิญ
export type Access = 'in' | 'verify' | 'out';
export const accessOf = (u: { email: string; verified: boolean; closed: boolean; invited: boolean }, raw?: string): Access =>
  !u.closed ? 'in' : !u.invited && !listed(u.email, raw) ? 'out' : u.verified ? 'in' : 'verify';
// คอลัมน์ที่ accessOf ใช้ · ต้องมีตาราง eco_users ชื่อย่อ u ในคำสั่ง
export const ACCESS_COLS = `coalesce((select private_mode from eco_auth_settings), true) as closed, exists (select 1 from eco_access_invites i where i.email = lower(u.email)) as invited`;
export async function accessFor(db: Q, id: string, raw?: string): Promise<Access> {
  const u = (await db.query(`select u.email, u.verified_at is not null as verified, ${ACCESS_COLS} from eco_users u where u.id = $1`, [id])).rows[0];
  return u ? accessOf(u, raw) : 'out';
}

// ---- เจ้าของจัดการรายชื่อ ----
const MAX = 50;
export async function access(db: Q, raw?: string) {
  const invites = (await db.query('select i.email, i.created_at, u.id is not null as joined, coalesce(u.verified_at is not null, false) as verified from eco_access_invites i left join eco_users u on lower(u.email) = i.email order by i.created_at desc, i.email')).rows;
  const rest = (await db.query('select u.email, u.created_at from eco_users u where not exists (select 1 from eco_access_invites i where i.email = lower(u.email)) order by u.created_at desc')).rows;
  return { closed: await closedNow(db), invites, waiting: rest.filter((u: any) => !listed(u.email, raw)).slice(0, 100) };
}
export async function setClosed(db: Q, on: unknown) {
  if (typeof on !== 'boolean') throw new Err(400, 'closed', 'ค่าเปิดหรือปิดเว็บไม่ถูกต้อง');
  await db.query('update eco_auth_settings set private_mode = $1, updated_at = now()', [on]);
}
export async function invite(db: Q, by: string, emails: unknown): Promise<number> {
  if (!Array.isArray(emails) || !emails.length || emails.length > MAX) throw new Err(400, 'emails', `ใส่อีเมลครั้งละ 1 ถึง ${MAX} อีเมล`);
  const list = [...new Set(emails.map((e) => String(e).trim().toLowerCase()))], bad = list.find((e) => !okEmail(e));
  if (bad !== undefined) throw new Err(400, 'email', 'อีเมลไม่ถูกต้อง: ' + bad.slice(0, 80));
  return (await db.query('insert into eco_access_invites (email, invited_by) select x, $2 from unnest($1::text[]) x on conflict do nothing', [list, by])).rowCount ?? 0;
}
export async function uninvite(db: Q, email: unknown) {
  if (!(await db.query('delete from eco_access_invites where email = $1', [String(email ?? '').trim().toLowerCase()])).rowCount) throw new Err(404, 'not_found', 'ไม่มีอีเมลนี้ในรายชื่อ');
}
