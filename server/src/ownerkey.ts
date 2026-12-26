// กุญแจเจ้าของ: คำสั่งเจ้าของต้องมีลายเซ็นจาก passkey ที่กุญแจแม่รับรองแล้ว
// กุญแจแม่อยู่กับเจ้าของนอกระบบ · server รู้แค่กุญแจสาธารณะ (OWNER_ROOT_KEY) · ไม่ตั้งค่านี้ = ยังไม่ล็อก ใช้กติกาเดิม
import { createHash, createPublicKey, randomUUID, verify, type KeyObject } from 'node:crypto';
import { Err, type Q } from './space.ts';

export const ASK_SECONDS = 120, SIGN_HOURS = 24, MAX_PENDING = 5;
const B64 = /^[A-Za-z0-9_-]+$/, UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const sha = (b: string | Buffer) => createHash('sha256').update(b).digest();
const bad = (say: string, code = 'owner_proof') => new Err(403, code, say);
const bytes = (v: unknown, max: number): Buffer => { if (typeof v !== 'string' || !B64.test(v) || v.length > max) throw new Err(400, 'owner_proof', 'ข้อมูลยืนยันจาก passkey ไม่ครบ ลองใหม่อีกครั้ง'); return Buffer.from(v, 'base64url'); };

// ---- กุญแจแม่ ----
export type Root = { key: KeyObject; print: string };
export function rootOf(raw = process.env.OWNER_ROOT_KEY): Root | null {
  const s = (raw ?? '').trim(); if (!s) return null;
  const m = /^qok1_([A-Za-z0-9_-]{43})$/.exec(s);
  // ตั้งค่าไว้แต่อ่านไม่ได้ = ปิดไว้ก่อน ห้ามกลายเป็นไม่ล็อก
  if (!m) throw new Err(503, 'owner_root', 'ค่า OWNER_ROOT_KEY ไม่ถูกต้อง คำสั่งเจ้าของจึงถูกปิดไว้ก่อน');
  return { key: createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: m[1] }, format: 'jwk' }), print: printOf(sha(Buffer.from(m[1], 'base64url')).toString('hex')) };
}
export const printOf = (hex: string) => hex.slice(0, 16).replace(/(.{4})(?=.)/g, '$1-');
const signed = (root: Root, text: string | null, sig: string | null) => { if (!text || !sig || !/^[A-Za-z0-9_-]{86}$/.test(sig)) return false; try { return verify(null, Buffer.from(text), root.key, Buffer.from(sig, 'base64url')); } catch { return false; } };
// ใบที่กุญแจแม่เซ็น · รูปแบบเดียวกับโปรแกรม quark-owner-key ห้ามแก้ฝั่งเดียว
export const statement = (act: 'key.add' | 'key.revoke', host: string, spki: string, id: string, now = Date.now()) =>
  ['QUARK-OWNER-V1', 'act: ' + act, 'app: quark', 'host: ' + host, 'key: ' + sha(Buffer.from(spki, 'base64url')).toString('hex'), 'id: ' + id, 'exp: ' + new Date(now + SIGN_HOURS * 3600_000).toISOString()].join('\n');
const late = (text: string) => !(Date.parse(/^exp: (.+)$/m.exec(text)?.[1] ?? '') > Date.now());

// ---- ที่อยู่เว็บ ----
export type Site = { host: string; rp: string };
export function siteOf(host: string | null): Site { const h = (host ?? '').toLowerCase(); try { const u = new URL('https://' + h); if (u.host !== h) throw 0; return { host: h, rp: u.hostname }; } catch { throw new Err(400, 'host', 'ไม่รู้ว่าเปิดจากเว็บไหน'); } }

// ---- ตรวจสิ่งที่เบราว์เซอร์ส่งมา (WebAuthn) ----
function client(raw: Buffer, type: string, challenge: string, site: Site) {
  let c: any; try { c = JSON.parse(raw.toString('utf8')); } catch { throw bad('ข้อมูลจาก passkey อ่านไม่ได้'); }
  let o: URL; try { o = new URL(c.origin); } catch { throw bad('passkey มาจากเว็บอื่น'); }
  if (c.type !== type || c.challenge !== challenge) throw bad('passkey นี้ยืนยันคนละคำสั่ง ลองใหม่อีกครั้ง');
  if (o.host !== site.host || !(o.protocol === 'https:' || (o.protocol === 'http:' && o.hostname === 'localhost')) || c.crossOrigin === true) throw bad('passkey มาจากเว็บอื่น');
}
function device(ad: Buffer, site: Site) {
  if (ad.length < 37 || !ad.subarray(0, 32).equals(sha(site.rp))) throw bad('passkey นี้เป็นของเว็บอื่น');
  if ((ad[32] & 5) !== 5) throw bad('อุปกรณ์ไม่ได้ยืนยันตัวคน ต้องใช้ลายนิ้วมือ ใบหน้า หรือ PIN');
  return ad.readUInt32BE(33);
}
function publicKey(spki: string): { key: KeyObject; hash: 'sha256' | null } {
  let key: KeyObject; try { key = createPublicKey({ key: Buffer.from(spki, 'base64url'), type: 'spki', format: 'der' }); } catch { throw new Err(400, 'owner_key_bad', 'อ่านกุญแจจากอุปกรณ์นี้ไม่ได้'); }
  const d = key.asymmetricKeyDetails;
  if (key.asymmetricKeyType === 'ed25519') return { key, hash: null };
  if ((key.asymmetricKeyType === 'ec' && d?.namedCurve === 'prime256v1') || (key.asymmetricKeyType === 'rsa' && (d?.modulusLength ?? 0) >= 2048)) return { key, hash: 'sha256' };
  throw new Err(400, 'owner_key_bad', 'อุปกรณ์นี้ใช้กุญแจชนิดที่ยังไม่รองรับ');
}

// ---- กุญแจที่ใช้ได้ ----
type Key = { id: string; name: string; cred_id: string; spki: string; uses: string; add_text: string; add_sig: string | null; off_text: string | null; created_at: string; active_at: string | null; used_at: string | null; revoked_at: string | null };
const keys = async (db: Q, me: string, site: Site): Promise<Key[]> => (await db.query('select * from eco_owner_keys where account_id = $1 and host = $2 order by created_at', [me, site.host])).rows;
// ลายเซ็นต้องเป็นของกุญแจแม่ดอกปัจจุบัน และใบต้องพูดถึงกุญแจดอกนี้ เว็บนี้ แถวนี้
const usable = (root: Root, site: Site, k: Key) => !!k.active_at && !k.revoked_at && signed(root, k.add_text, k.add_sig) && k.add_text.startsWith(statement('key.add', site.host, k.spki, k.id).replace(/exp: .+$/, 'exp: '));

const stable = (v: any): any => Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])])) : v;
const digestOf = (id: string, me: string, site: Site, act: string, args: unknown) => sha(JSON.stringify([id, me, site.host, act, stable(args)])).toString('base64url');
async function ask(db: Q, me: string, kind: 'add' | 'do', digest: (id: string) => string) {
  await db.query("delete from eco_owner_asks where account_id = $1 and expires_at < now() - interval '1 day'", [me]);
  const id = randomUUID(), d = digest(id); await db.query("insert into eco_owner_asks (id, account_id, kind, digest, expires_at) values ($1,$2,$3,$4, now() + make_interval(secs => $5))", [id, me, kind, d, ASK_SECONDS]); return { id, challenge: d };
}
const take = async (db: Q, me: string, id: string, kind: string, digest: string) => (await db.query('update eco_owner_asks set used_at = now() where id = $1 and account_id = $2 and kind = $3 and digest = $4 and used_at is null and expires_at > now() returning id', [id, me, kind, digest])).rows.length > 0;

/** ตรวจว่าคำสั่งนี้เจ้าของยืนยันด้วย passkey แล้ว · ยังไม่มีหลักฐาน = 428 พร้อมใบคำสั่งให้เซ็น */
export async function prove(db: Q, q: { me: string; site: Site; act: string; args: unknown; proof?: string | null }, root = rootOf()): Promise<void> {
  if (!root) return;
  const list = (await keys(db, q.me, q.site)).filter((k) => usable(root, q.site, k));
  if (!list.length) throw new Err(403, 'owner_nokey', 'คำสั่งนี้ต้องใช้กุญแจเจ้าของ แต่ยังไม่มี passkey ที่ใช้ได้กับเว็บนี้ เพิ่มที่ Connect › กุญแจเจ้าของ');
  if (!q.proof) throw new Err(428, 'owner_key', 'ยืนยันคำสั่งนี้ด้วย passkey ของเจ้าของ', { ...(await ask(db, q.me, 'do', (id) => digestOf(id, q.me, q.site, q.act, q.args))), rp: q.site.rp, creds: list.map((k) => k.cred_id) });
  let p: any; try { if (q.proof.length > 12_000) throw 0; p = JSON.parse(Buffer.from(q.proof, 'base64url').toString('utf8')); } catch { throw new Err(400, 'owner_proof', 'ข้อมูลยืนยันจาก passkey ไม่ครบ ลองใหม่อีกครั้ง'); }
  if (!UUID.test(String(p?.id))) throw new Err(400, 'owner_proof', 'ข้อมูลยืนยันจาก passkey ไม่ครบ ลองใหม่อีกครั้ง');
  const k = list.find((x) => x.cred_id === p.cred); if (!k) throw bad('passkey ดอกนี้ใช้ไม่ได้ อาจถูกถอนไปแล้ว');
  const cd = bytes(p.client, 4000), ad = bytes(p.auth, 2000), sig = bytes(p.sig, 2000), digest = digestOf(p.id, q.me, q.site, q.act, q.args);
  client(cd, 'webauthn.get', digest, q.site); const n = device(ad, q.site), pk = publicKey(k.spki);
  let ok = false; try { ok = verify(pk.hash, Buffer.concat([ad, sha(cd)]), pk.key, sig); } catch {}
  if (!ok) throw bad('ลายเซ็นจาก passkey ไม่ถูกต้อง');
  if (!(await take(db, q.me, p.id, 'do', digest))) throw bad('ใบคำสั่งนี้หมดอายุหรือถูกใช้ไปแล้ว ลองใหม่อีกครั้ง', 'owner_used');
  // ตัวนับถอยหลัง = กุญแจอาจถูกคัดลอก · อุปกรณ์ที่ไม่นับส่ง 0 เสมอ
  const up = await db.query('with k as (update eco_owner_keys set uses = $2, used_at = now() where id = $1 and revoked_at is null and ((uses = 0 and $2::bigint = 0) or $2::bigint > uses) returning id) insert into eco_owner_log (account_id, key_id, act, digest) select $3, id, $4, $5 from k returning id', [k.id, n, q.me, q.act, digest]);
  if (!up.rows.length) throw bad('ตัวนับของ passkey ย้อนหลังหรือถูกถอนแล้ว ถอนดอกนี้แล้วเพิ่มใหม่');
}

// ---- จัดการกุญแจ ----
export async function overview(db: Q, me: string, site: Site, root = rootOf()) {
  if (!root) return { locked: false, host: site.host, keys: [], log: [] };
  const log = (await db.query('select l.act, l.at, k.name from eco_owner_log l left join eco_owner_keys k on k.id = l.key_id where l.account_id = $1 order by l.at desc, l.id desc limit 10', [me])).rows;
  return { locked: true, root: root.print, host: site.host, log, keys: (await keys(db, me, site)).filter((k) => !k.revoked_at && (k.active_at || !late(k.add_text))).map((k) => ({ id: k.id, name: k.name, print: printOf(sha(Buffer.from(k.spki, 'base64url')).toString('hex')), state: usable(root, site, k) ? 'on' : k.active_at ? 'old' : 'wait', usedAt: k.used_at, sign: k.active_at ? null : k.add_text })) };
}
const need = (root: Root | null) => { if (!root) throw new Err(409, 'owner_off', 'ยังไม่ได้ตั้ง OWNER_ROOT_KEY จึงยังเพิ่ม passkey ไม่ได้'); return root; };
export async function addStart(db: Q, me: string, site: Site, root = rootOf()) {
  need(root); const list = await keys(db, me, site);
  if (list.filter((k) => !k.active_at && !late(k.add_text)).length >= MAX_PENDING) throw new Err(409, 'owner_many', 'มี passkey ที่รอกุญแจแม่เซ็นอยู่หลายดอกแล้ว เซ็นหรือรอให้หมดอายุก่อน');
  return { ...(await ask(db, me, 'add', (id) => digestOf(id, me, site, 'add', null))), rp: site.rp, skip: list.filter((k) => !k.revoked_at && k.active_at).map((k) => k.cred_id) };
}
export async function addFinish(db: Q, me: string, site: Site, b: any, root = rootOf()) {
  need(root); const name = String(b?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60); if (!name) throw new Err(400, 'name', 'ตั้งชื่อให้ passkey เช่น มือถือของฉัน');
  if (!UUID.test(String(b?.id))) throw new Err(400, 'owner_proof', 'ข้อมูลจาก passkey ไม่ครบ ลองใหม่อีกครั้ง');
  const cred = bytes(b.cred, 1400), cd = bytes(b.client, 4000), ad = bytes(b.auth, 6000), spki = bytes(b.spki, 1200).toString('base64url'), digest = digestOf(b.id, me, site, 'add', null);
  client(cd, 'webauthn.create', digest, site); device(ad, site); publicKey(spki);
  // รหัส passkey ในข้อมูลอุปกรณ์ต้องตรงกับที่ส่งมา
  if (!(ad[32] & 64) || ad.length < 55 || !ad.subarray(55, 55 + ad.readUInt16BE(53)).equals(cred) || cred.length < 12) throw bad('ข้อมูลจาก passkey ไม่ตรงกัน');
  if (!(await take(db, me, b.id, 'add', digest))) throw bad('หมดเวลาเพิ่ม passkey ลองใหม่อีกครั้ง', 'owner_used');
  const id = randomUUID(), text = statement('key.add', site.host, spki, id);
  if (!(await db.query('insert into eco_owner_keys (id, account_id, host, name, cred_id, spki, add_text) values ($1,$2,$3,$4,$5,$6,$7) on conflict (cred_id) do nothing returning id', [id, me, site.host, name, cred.toString('base64url'), spki, text])).rows.length) throw new Err(409, 'exists', 'passkey ดอกนี้เพิ่มไว้แล้ว');
  return { id, sign: text };
}
const row = async (db: Q, me: string, site: Site, id: unknown) => { const k = UUID.test(String(id)) ? (await keys(db, me, site)).find((x) => x.id === id && !x.revoked_at) : null; if (!k) throw new Err(404, 'not_found', 'ไม่พบ passkey ดอกนี้'); return k; };
const checked = (root: Root, text: string, sig: unknown) => { const s = String(sig ?? '').replace(/\s+/g, ''); if (late(text)) throw new Err(409, 'owner_late', 'ใบนี้หมดอายุแล้ว สร้างใบใหม่'); if (!signed(root, text, s)) throw new Err(403, 'owner_sig', 'ลายเซ็นไม่ตรงกับกุญแจแม่ ตรวจว่าคัดลอกครบและเซ็นใบล่าสุด'); return s; };
export async function activate(db: Q, me: string, site: Site, id: unknown, sig: unknown, root = rootOf()) {
  const r = need(root), k = await row(db, me, site, id); if (k.active_at) throw new Err(409, 'exists', 'passkey ดอกนี้เปิดใช้แล้ว');
  const s = checked(r, k.add_text, sig); await db.query("with k as (update eco_owner_keys set add_sig = $2, active_at = now() where id = $1 and active_at is null returning id) insert into eco_owner_log (account_id, key_id, act, digest) select $3, id, 'key.add', $4 from k", [k.id, s, me, sha(k.add_text).toString('base64url')]);
}
/** ไม่ส่งลายเซ็น = ขอใบถอน · ส่งลายเซ็นของกุญแจแม่ = ถอน · session อย่างเดียวถอนไม่ได้ กันคนขโมย session มาล็อกเจ้าของออก */
export async function revoke(db: Q, me: string, site: Site, id: unknown, sig?: unknown, root = rootOf()): Promise<{ sign?: string }> {
  const r = need(root), k = await row(db, me, site, id);
  if (!sig) { const text = k.off_text && !late(k.off_text) ? k.off_text : statement('key.revoke', site.host, k.spki, k.id); await db.query('update eco_owner_keys set off_text = $2 where id = $1', [k.id, text]); return { sign: text }; }
  if (!k.off_text) throw new Err(409, 'owner_late', 'ขอใบถอนก่อน');
  const s = checked(r, k.off_text, sig); await db.query("with k as (update eco_owner_keys set off_sig = $2, revoked_at = now() where id = $1 and revoked_at is null returning id) insert into eco_owner_log (account_id, key_id, act, digest) select $3, id, 'key.revoke', $4 from k", [k.id, s, me, sha(k.off_text).toString('base64url')]); return {};
}
