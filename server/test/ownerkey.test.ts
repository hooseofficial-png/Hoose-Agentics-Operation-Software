import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, randomUUID, sign } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import pg from 'pg';
import { createUser } from '../src/account.ts';
import { rootOf, siteOf, statement, prove, overview, addStart, addFinish, activate, revoke } from '../src/ownerkey.ts';

const base = process.env.TEST_DATABASE_URL ?? '', name = 'ownerkey_test_' + process.pid; let pool: pg.Pool, db: pg.Pool, me: string;
const sql = (f: string) => db.query(readFileSync(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'));
const sha = (b: string | Buffer) => createHash('sha256').update(b).digest(), b64 = (b: Buffer) => b.toString('base64url');
// กุญแจแม่และอุปกรณ์จำลอง สร้างใหม่ทุกครั้งที่รัน
const mother = () => { const k = generateKeyPairSync('ed25519'); return { root: rootOf('qok1_' + k.publicKey.export({ format: 'jwk' }).x)!, sign: (t: string) => b64(sign(null, Buffer.from(t), k.privateKey)) }; };
const M = mother(), site = siteOf('quark.test'), AI = { act: 'POST /api/admin/ai', args: { enabled: false } };
function phone(kind: 'ec' | 'ed' = 'ec', at = site) {
  const k = kind === 'ec' ? generateKeyPairSync('ec', { namedCurve: 'P-256' }) : generateKeyPairSync('ed25519') as any, id = randomBytes(32); let n = 0;
  const cd = (type: string, challenge: string, o: any = {}) => Buffer.from(JSON.stringify({ type, challenge, origin: 'https://' + at.host, ...o }));
  const ad = (flags: number, count: number) => { const c = Buffer.alloc(4); c.writeUInt32BE(count); return Buffer.concat([sha(at.rp), Buffer.from([flags]), c]); };
  return { cred: b64(id),
    make: (s: any, label = 'มือถือ') => { const len = Buffer.alloc(2); len.writeUInt16BE(id.length); return { id: s.id, name: label, cred: b64(id), client: b64(cd('webauthn.create', s.challenge)), auth: b64(Buffer.concat([ad(0x45, 0), Buffer.alloc(16), len, id, Buffer.from([0xa0])])), spki: b64(k.publicKey.export({ type: 'spki', format: 'der' })) }; },
    get: (a: any, o: any = {}) => { const c = cd('webauthn.get', a.challenge, o.client), d = ad(o.flags ?? 5, o.count ?? ++n), s = sign(kind === 'ec' ? 'sha256' : null, Buffer.concat([d, sha(c)]), k.privateKey); return b64(Buffer.from(JSON.stringify({ id: o.id ?? a.id, cred: b64(id), client: b64(c), auth: b64(d), sig: b64(s) }))); } };
}
const enrol = async (p: ReturnType<typeof phone>, label?: string) => { const r = await addFinish(db, me, site, p.make(await addStart(db, me, site, M.root), label), M.root); await activate(db, me, site, r.id, M.sign(r.sign), M.root); return r.id; };
const go = (proof?: string, q: any = AI, at = site, root = M.root) => prove(db, { me, site: at, ...q, proof }, root);
const ask = async (q: any = AI) => { try { await go(undefined, q); } catch (e: any) { assert.equal(e.status, 428, e.message); return e.extra; } throw new Error('ควรขอลายเซ็น'); };
const no = (status: number, code: string) => (e: any) => { assert.equal(`${e.status} ${e.code}`, `${status} ${code}`, e.message); return true; };
const clean = () => db.query('delete from eco_owner_keys');

before(async () => {
  assert.match(base, /localhost|127\.0\.0\.1/, 'ทดสอบกับฐานข้อมูลในเครื่องเท่านั้น'); pool = new pg.Pool({ connectionString: base }); await pool.query('create database ' + name);
  const u = new URL(base); u.pathname = '/' + name; db = new pg.Pool({ connectionString: u.toString() });
  for (const f of ['001_ai_credits', '003_app', '008_quasar', '011_auth', '033_private_access', '034_owner_keys', '034_owner_keys']) await sql(f); await db.query('update eco_auth_settings set private_mode = false');
  me = await createUser(db, { email: randomUUID() + '@t.co', name: 'เจ้าของ', pw: 'password-1' });
});
after(async () => { await db.end(); await pool.query('drop database ' + name); await pool.end(); });

test('ยังไม่ตั้ง OWNER_ROOT_KEY = ใช้กติกาเดิม · ตั้งผิด = ปิดคำสั่ง ไม่ใช่เปิด', async () => {
  assert.equal(rootOf(''), null); await go(undefined, AI, site, null as any); assert.equal((await overview(db, me, site, null)).locked, false);
  for (const bad of ['qok1_x', 'hello', 'qok1_' + 'A'.repeat(44)]) assert.throws(() => rootOf(bad), no(503, 'owner_root'));
});
test('ล็อกแล้วยังไม่มี passkey: คำสั่งถูกปฏิเสธ · session อย่างเดียวเปิดใช้ passkey ไม่ได้', async () => {
  await assert.rejects(go(), no(403, 'owner_nokey')); const p = phone(), r = await addFinish(db, me, site, p.make(await addStart(db, me, site, M.root)), M.root);
  await assert.rejects(activate(db, me, site, r.id, undefined, M.root), no(403, 'owner_sig')); await assert.rejects(activate(db, me, site, r.id, mother().sign(r.sign), M.root), no(403, 'owner_sig')); await assert.rejects(go(), no(403, 'owner_nokey'));
  await activate(db, me, site, r.id, M.sign(r.sign), M.root); await go(p.get(await ask())); await clean();
});
test('passkey ถูกต้องผ่าน (P-256 และ Ed25519) · ใช้ซ้ำไม่ได้ แม้ส่งพร้อมกัน', async () => {
  for (const kind of ['ec', 'ed'] as const) { const p = phone(kind); await enrol(p); const proof = p.get(await ask()), r = await Promise.allSettled([go(proof), go(proof), go(proof)]); assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1); await assert.rejects(go(proof), no(403, 'owner_used')); }
  const log = (await overview(db, me, site, M.root)).log; assert.equal(log[0].act, AI.act); await clean();
});
test('ลายเซ็นผูกกับคำสั่ง ข้อมูล เว็บ และเวลา', async () => {
  const p = phone(); await enrol(p); const fresh = async (o?: any) => p.get(await ask(), o);
  await assert.rejects(go(await fresh(), { ...AI, args: { enabled: true } }), no(403, 'owner_proof')); await assert.rejects(go(await fresh(), { ...AI, act: 'POST /api/admin/signup' }), no(403, 'owner_proof'));
  await assert.rejects(go(await fresh({ client: { origin: 'https://evil.test' } })), no(403, 'owner_proof')); await assert.rejects(go(await fresh({ client: { origin: 'http://quark.test' } })), no(403, 'owner_proof')); await assert.rejects(go(await fresh({ client: { type: 'webauthn.create' } })), no(403, 'owner_proof'));
  await assert.rejects(go(await fresh({ flags: 1 })), no(403, 'owner_proof'), 'ต้องยืนยันตัวคน'); await assert.rejects(go(await fresh(), AI, siteOf('other.test')), no(403, 'owner_nokey'));
  await assert.rejects(go(phone().get(await ask())), no(403, 'owner_proof')); for (const x of ['x', b64(Buffer.from('{}')), b64(Buffer.from('null'))]) await assert.rejects(go(x), no(400, 'owner_proof'));
  const late = await fresh(); await db.query("update eco_owner_asks set expires_at = now() - interval '1 second'"); await assert.rejects(go(late), no(403, 'owner_used'));
  await go(p.get(await ask({ ...AI, args: { b: 1, a: 2 } })), { ...AI, args: { a: 2, b: 1 } }); await clean();
});
test('ตัวนับย้อนหลังถูกปฏิเสธ · อุปกรณ์ที่ไม่นับ (0) ใช้ได้ตลอด', async () => {
  const p = phone(); await enrol(p); await go(p.get(await ask(), { count: 9 })); await assert.rejects(go(p.get(await ask(), { count: 9 })), no(403, 'owner_proof')); await clean();
  const q = phone(); await enrol(q); await go(q.get(await ask(), { count: 0 })); await go(q.get(await ask(), { count: 0 })); await clean();
});
test('แก้แถวในฐานตรงๆ ไม่ได้อำนาจ: เปลี่ยนกุญแจหรือใส่ลายเซ็นปลอมแล้วใช้ไม่ได้', async () => {
  const p = phone(), thief = phone(), id = await enrol(p), t = thief.make({ id: randomUUID(), challenge: 'x' });
  await db.query('update eco_owner_keys set spki = $1, cred_id = $2 where id = $3', [t.spki, t.cred, id]); await assert.rejects(go(), no(403, 'owner_nokey')); await clean();
  const text = statement('key.add', site.host, t.spki, id); await db.query("insert into eco_owner_keys (id, account_id, host, name, cred_id, spki, add_text, add_sig, active_at) values ($1,$2,$3,'x',$4,$5,$6,$7, now())", [id, me, site.host, t.cred, t.spki, text, mother().sign(text)]); await assert.rejects(go(), no(403, 'owner_nokey')); await clean();
});
test('ซ้อมมือถือหาย: ใช้ดอกสำรอง ถอนดอกที่หายด้วยกุญแจแม่ · session อย่างเดียวถอนไม่ได้', async () => {
  const lost = phone(), spare = phone(), id = await enrol(lost), keep = await enrol(spare, 'สำรอง'); await go(spare.get(await ask()));
  const r = await revoke(db, me, site, id, undefined, M.root); await assert.rejects(revoke(db, me, site, id, 'A'.repeat(86), M.root), no(403, 'owner_sig')); await assert.rejects(revoke(db, me, site, keep, M.sign(r.sign!), M.root), no(409, 'owner_late'));
  const before = lost.get(await ask()); await revoke(db, me, site, id, M.sign(r.sign!), M.root); await assert.rejects(go(before), no(403, 'owner_proof'), 'ใบที่ขอไว้ก่อนถอนก็ใช้ไม่ได้'); await go(spare.get(await ask()));
  await assert.rejects(activate(db, me, site, id, 'x', M.root), no(404, 'not_found')); await clean();
});
test('ซ้อมกุญแจแม่หายหรือรั่ว: เปลี่ยนดอกใหม่แล้วดอกที่ดอกเก่าเซ็นใช้ไม่ได้ทันที', async () => {
  const p = phone(), N = mother(); await enrol(p); await assert.rejects(go(undefined, AI, site, N.root), no(403, 'owner_nokey')); assert.equal((await overview(db, me, site, N.root)).keys[0].state, 'old');
  const q = phone(), r = await addFinish(db, me, site, q.make(await addStart(db, me, site, N.root)), N.root); await activate(db, me, site, r.id, N.sign(r.sign), N.root);
  try { await go(undefined, AI, site, N.root); assert.fail(); } catch (e: any) { assert.equal(e.status, 428); assert.deepEqual(e.extra.creds, [q.cred]); await go(q.get(e.extra), AI, site, N.root); } await clean();
});
test('ใบขอหมดอายุและจำนวนที่รอมีเพดาน · คนอื่นใช้กุญแจของเจ้าของไม่ได้', async () => {
  const r = await addFinish(db, me, site, phone().make(await addStart(db, me, site, M.root)), M.root), old = r.sign.replace(/exp: .+/, 'exp: 2020-01-01T00:00:00.000Z'); await db.query('update eco_owner_keys set add_text = $1 where id = $2', [old, r.id]);
  await assert.rejects(activate(db, me, site, r.id, M.sign(old), M.root), no(409, 'owner_late')); for (let i = 0; i < 5; i++) await addFinish(db, me, site, phone().make(await addStart(db, me, site, M.root)), M.root); await assert.rejects(addStart(db, me, site, M.root), no(409, 'owner_many')); await clean();
  const p = phone(); await enrol(p); const other = await createUser(db, { email: randomUUID() + '@t.co', name: 'x', pw: 'password-1' }); await assert.rejects(prove(db, { me: other, site, ...AI, proof: p.get(await ask()) }, M.root), no(403, 'owner_nokey')); await clean();
});
test('ทุกคำสั่งเขียนของเจ้าของผ่าน ownerDoes · หน้าจอไม่มีทางส่งรหัสลับ', () => {
  const dir = new URL('../../app/api/admin/', import.meta.url);
  for (const f of readdirSync(dir)) { const s = readFileSync(new URL(f + '/route.ts', dir), 'utf8'), writes = s.match(/export const (POST|PATCH|PUT|DELETE)\b/g)?.length ?? 0; assert.equal(s.match(/await ownerDoes\(req\)/g)?.length ?? 0, writes, f); assert.doesNotMatch(s, /body\(req\)|export async function/, f + ' ต้องใช้ข้อมูลชุดที่ passkey ยืนยัน'); }
});
