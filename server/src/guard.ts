// Passcode ยาม (4 หน้า) ตรวจที่ server: เก็บเป็น scrypt · ผิด 5 ครั้งพัก 15 นาที แล้วนานขึ้นเรื่อย ๆ
import { createHash, timingSafeEqual } from 'node:crypto';
import { hashPass, checkPass } from '../../lib/pass.ts';
import { Err, spaceOf, type Q, type Space } from './space.ts';
const PIN = /^[0-9]{4}$/, sha = (t: string) => createHash('sha256').update(t).digest('hex');
const pin = (v: unknown) => { if (typeof v !== 'string' || !PIN.test(v)) throw new Err(400, 'pin', 'Passcode ต้องเป็นหน้ายาม 4 หน้า'); return v; };
const ROW = 'hash, entry, fails, locked_until, greatest(0, ceil(extract(epoch from locked_until - now())))::int as wait';
async function row(db: Q, s: Space) {
  const get = async () => (await db.query(`select ${ROW} from eco_guard_pins where owner_id = $1 and space_id = $2`, [s.owner, s.space])).rows[0];
  const r = await get(); if (r) return r;
  // รหัสที่ตั้งไว้ก่อนย้ายมา server อยู่ในข้อมูลหน้าจอเป็น SHA-256 · รับมาครั้งเดียว ไม่ต้องตั้งใหม่
  const l = (await db.query("select data->'spaces'->$2->'lock' as l from eco_app_state where account_id = $1", [s.owner, s.space])).rows[0]?.l;
  if (!l || !/^[0-9a-f]{64}$/.test(l.hash ?? '')) return null;
  await db.query("insert into eco_guard_pins (owner_id, space_id, hash, entry) values ($1,$2,$3,$4) on conflict do nothing", [s.owner, s.space, 'sha256$' + l.hash, l.entry === true]); return get();
}
// นับครั้งก่อนตรวจ (กดพร้อมกันกี่ครั้งก็เดาได้ไม่เกินกำหนด) ถูกแล้วค่อยล้าง
async function verify(db: Q, s: Space, code: string) {
  const w = [s.owner, s.space], r = (await db.query(`update eco_guard_pins set fails = fails + 1, updated_at = now(),
    locked_until = case when (fails + 1) % 5 = 0 then now() + case when fails + 1 >= 15 then interval '24 hours' when fails + 1 >= 10 then interval '1 hour' else interval '15 minutes' end end
    where owner_id = $1 and space_id = $2 and (locked_until is null or locked_until <= now()) returning ${ROW}`, w)).rows[0];
  if (!r) { const n = await row(db, s); throw new Err(429, 'locked', 'ใส่ผิดหลายครั้ง รอ ' + Math.max(1, Math.ceil((n?.wait ?? 60) / 60)) + ' นาที', { wait: n?.wait ?? 60 }); }
  const old = r.hash.startsWith('sha256$'), ok = old ? timingSafeEqual(Buffer.from(r.hash.slice(7)), Buffer.from(sha('hoose:' + s.space + ':' + code))) : await checkPass(code, r.hash);
  if (!ok) { const left = 5 - (r.fails % 5); throw new Err(403, 'wrong', left === 5 ? 'ใส่ผิดหลายครั้ง รอ ' + Math.ceil(r.wait / 60) + ' นาที' : 'Passcode ไม่ถูกต้อง เหลืออีก ' + left + ' ครั้ง', { left: left % 5 }); }
  await db.query('update eco_guard_pins set fails = 0, locked_until = null, hash = $3 where owner_id = $1 and space_id = $2', [...w, old ? await hashPass(code) : r.hash]);
  if (old) await db.query("update eco_app_state set data = data #- array['spaces', $2::text, 'lock', 'hash'] where account_id = $1 and data->'spaces'->$2->'lock' ? 'hash'", w);
}
const view = (r: any) => ({ set: !!r, entry: !!r?.entry, wait: r?.wait ?? 0 });
export async function guardState(db: Q, me: string, ws: unknown) { return view(await row(db, await spaceOf(db, me, ws))); }
// fresh = เพิ่งเข้าสู่ระบบใหม่ภายใน 5 นาที ใช้แทนรหัสเดิมเมื่อลืม
export async function guardDo(db: Q, me: string, b: any, fresh: boolean) {
  const s = await spaceOf(db, me, b?.ws), r = await row(db, s), w = [s.owner, s.space], own = () => { if (!s.mine) throw new Err(403, 'owner', 'เฉพาะเจ้าของ Workspace'); }, some = () => { if (!r) throw new Err(404, 'unset', 'Workspace นี้ยังไม่ได้ตั้ง Passcode'); };
  if (b.do === 'check') { some(); await verify(db, s, pin(b.pin)); return { ok: true, ...view(await row(db, s)) }; }
  if (b.do === 'set') {
    own(); const code = pin(b.pin); if (new Set(code).size < 3) throw new Err(400, 'weak', 'ใช้หน้าต่างกันอย่างน้อย 3 หน้า');
    if (r && !fresh) { if (b.old === undefined) throw new Err(409, 'exists', 'ใส่ Passcode เดิมก่อนตั้งใหม่'); await verify(db, s, pin(b.old)); }
    await db.query('insert into eco_guard_pins (owner_id, space_id, hash) values ($1,$2,$3) on conflict (owner_id, space_id) do update set hash = excluded.hash, fails = 0, locked_until = null, updated_at = now()', [...w, await hashPass(code)]);
    return { ok: true, ...view(await row(db, s)) };
  }
  if (b.do === 'entry') { own(); some(); if (typeof b.on !== 'boolean') throw new Err(400, 'on', 'ค่าไม่ถูกต้อง'); if (!b.on && r.entry && !fresh) await verify(db, s, pin(b.old)); await db.query('update eco_guard_pins set entry = $3, updated_at = now() where owner_id = $1 and space_id = $2', [...w, b.on]); return { ok: true, ...view(await row(db, s)) }; }
  if (b.do === 'reset' || b.do === 'remove') {
    own(); if (b.do === 'remove') { some(); if (!fresh) await verify(db, s, pin(b.old)); } else if (!fresh) throw new Err(403, 'signin', 'เข้าสู่ระบบใหม่เพื่อยืนยันตัวตนก่อนรีเซ็ต');
    // ล้างรหัสเดิมในข้อมูลหน้าจอด้วย ไม่งั้นจะถูกรับกลับมา
    await db.query('delete from eco_guard_pins where owner_id = $1 and space_id = $2', w);
    await db.query("update eco_app_state set data = data #- array['spaces', $2::text, 'lock'] where account_id = $1 and data->'spaces' ? $2", w); return { ok: true, set: false, entry: false, wait: 0 };
  }
  throw new Err(400, 'do', 'คำสั่งไม่ถูกต้อง');
}
