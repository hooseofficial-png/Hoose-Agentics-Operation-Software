import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import pg from 'pg';
import { putFile, listFiles, getFile, delFile, forAi, read, MAX } from '../src/files.ts';
import { guardState, guardDo } from '../src/guard.ts';
import { problems } from '../src/problems.ts';
import { sid } from '../src/space.ts';

// Postgres จริง (ฐานแยกของไฟล์นี้) · ไม่มีการเรียก Claude ในไฟล์นี้
process.env.TOKEN_KEY = 'test-only-key-'.repeat(4);
const base = process.env.TEST_DATABASE_URL ?? '', name = 'files_test_' + process.pid; let root: pg.Pool, db: pg.Pool;
const person = async (plan = 'plus', credits = 1000) => { const id = randomUUID(); await db.query('insert into eco_accounts (id, plan, credits_left) values ($1,$2,$3)', [id, plan, credits]); await db.query("insert into eco_users (id, email, name, pass_hash) values ($1,$2,'ทดสอบ','x')", [id, id + '@t.co']); await db.query('insert into eco_app_state (account_id, data) values ($1,$2) on conflict do nothing', [id, JSON.stringify({ cur: 'w1', list: [{ id: 'w1', name: 'หนึ่ง' }, { id: 'w2', name: 'สอง' }], spaces: { w1: {}, w2: {} } })]); return id; };
const join = async (owner: string, space: string, member: string) => { await db.query('insert into eco_party_members (owner_id, space_id, member_id) values ($1,$2,$3)', [owner, space, member]); return sid(owner, space); };
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'), bad = (status: number, code?: string) => (e: any) => e.status === status && (!code || e.code === code);

before(async () => {
  assert.match(base, /localhost|127\.0\.0\.1/, 'ทดสอบกับฐานข้อมูลในเครื่องเท่านั้น'); root = new pg.Pool({ connectionString: base }); await root.query('create database ' + name);
  const u = new URL(base); u.pathname = '/' + name; db = new pg.Pool({ connectionString: u.toString() });
  // 010 รันสองครั้ง: ต้องรันซ้ำได้
  for (const f of ['001_ai_credits', '003_app', '004_sources', '005_oauth', '006_party', '007_ai_result', '008_quasar', '009_quasar_link', '010_files_guard', '010_files_guard', '011_auth', '014_workspace_map', '021_members']) await db.query(readFileSync(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'));
});
after(async () => { await db.end(); await root.query('drop database ' + name); await root.end(); });

test('schema: RLS เปิดและมี index ครบ', async () => {
  const r = (await db.query("select relname, relrowsecurity from pg_class where relname in ('eco_files','eco_guard_pins')")).rows; assert.equal(r.length, 2); assert.ok(r.every((x) => x.relrowsecurity));
  assert.ok((await db.query("select 1 from pg_indexes where indexname = 'eco_files_space'")).rowCount);
});
test('ไฟล์: เก็บแบบเข้ารหัส อ่านกลับตรง และเห็นเฉพาะ Workspace นั้น', async () => {
  const u = await person(), a = await putFile(db, u, 'w1', 'บรีฟ.pdf', PDF), b = await putFile(db, u, 'w1', 'note.txt', Buffer.from('งบ 50,000 บาท')); assert.equal(a.kind, 'pdf'); assert.equal(b.kind, 'text');
  const raw = (await db.query('select body from eco_files where id = $1', [b.id])).rows[0].body as Buffer; assert.equal(raw.includes(Buffer.from('งบ')), false);
  assert.deepEqual((await getFile(db, u, a.id)).body, PDF); assert.equal((await getFile(db, u, b.id)).body.toString(), 'งบ 50,000 บาท');
  assert.equal((await listFiles(db, u, 'w1')).length, 2); assert.equal((await listFiles(db, u, 'w2')).length, 0);
});
test('ไฟล์: ย้ายแถวไปบัญชีอื่นแล้วถอดรหัสไม่ได้', async () => { const u = await person(), v = await person(), f = await putFile(db, u, 'w1', 'a.txt', Buffer.from('ลับ')); await db.query('update eco_files set account_id = $2 where id = $1', [f.id, v]); await assert.rejects(getFile(db, v, f.id)); });
test('ไฟล์: ตรวจเนื้อจริง ไม่เชื่อนามสกุล', async () => {
  const u = await person(), put = (n: any, b: Buffer) => putFile(db, u, 'w1', n, b);
  await assert.rejects(put('รูป.pdf', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2])), bad(415, 'type')); await assert.rejects(put('x.pdf', Buffer.from('%PDF-1.4 /Encrypt 5 0 R\n%%EOF')), bad(415, 'locked_pdf')); await assert.rejects(put('x.pdf', Buffer.from('%PDF-1.4 ตัดกลาง')), bad(415, 'broken_pdf'));
  await assert.rejects(put('x.txt', Buffer.alloc(0)), bad(400, 'empty')); await assert.rejects(put('x.txt', Buffer.from('  \n')), bad(400, 'empty')); await assert.rejects(put(' ', PDF), bad(400, 'name')); await assert.rejects(put('x.txt', Buffer.alloc(MAX + 1, 65)), bad(413, 'too_big')); await assert.rejects(putFile(db, u, '../x', 'a', PDF), bad(400, 'ws'));
  assert.equal(read(Buffer.from([0xca, 0xc7, 0xd1, 0xca, 0xb4, 0xd5])).body.toString(), 'สวัสดี');
});
test('ไฟล์: คนอื่นเปิด ลบ หรือส่งให้ Claude ไม่ได้ · สมาชิก Workspace ร่วมทำได้', async () => {
  const u = await person(), v = await person(), m = await person(), f = await putFile(db, u, 'w1', 'a.pdf', PDF), g = await putFile(db, u, 'w2', 'b.pdf', PDF), p = await join(u, 'w1', m);
  await assert.rejects(getFile(db, v, f.id), bad(404)); await assert.rejects(delFile(db, v, f.id), bad(404)); await assert.rejects(forAi(db, v, [{ id: f.id }]), bad(404)); await assert.rejects(listFiles(db, v, p), bad(404)); await assert.rejects(getFile(db, u, "' or 1=1"), bad(400));
  assert.equal((await getFile(db, m, f.id)).name, 'a.pdf'); await assert.rejects(getFile(db, m, g.id), bad(404)); assert.equal((await listFiles(db, m, p)).length, 1);
  const n = await putFile(db, m, p, 'c.txt', Buffer.from('จากทีม')); assert.equal((await db.query('select account_id from eco_files where id = $1', [n.id])).rows[0].account_id, u); assert.equal((await listFiles(db, u, 'w1')).length, 2);
  assert.equal((await delFile(db, m, f.id)).ok, true); await assert.rejects(getFile(db, u, f.id), bad(404));
});
test('ไฟล์: พื้นที่เต็มแล้วไม่รับเพิ่ม และลบบัญชีแล้วไฟล์หาย', async () => {
  const u = await person(); await db.query("insert into eco_files (account_id, space_id, name, kind, size, body) select $1, 'w1', 'f'||i, 'pdf', 4194304, '\\x00' from generate_series(1,24) i", [u]);
  assert.equal((await putFile(db, u, 'w1', 'ok.txt', Buffer.alloc(MAX, 65))).size, MAX); await assert.rejects(putFile(db, u, 'w1', 'over.txt', Buffer.from('a')), bad(507, 'full'));
  await db.query('delete from eco_accounts where id = $1', [u]); assert.equal((await db.query('select 1 from eco_files where account_id = $1', [u])).rowCount, 0);
});
test('ส่งให้ Claude: PDF เป็น base64 ข้อความเป็นข้อความ และตรวจรายการ', async () => {
  const u = await person(), a = await putFile(db, u, 'w1', 'a.pdf', PDF), b = await putFile(db, u, 'w1', 'b.txt', Buffer.from('ข้อมูล')), r = await forAi(db, u, [{ ref: 1, id: a.id }, { ref: 2, id: b.id }, { ref: 3, name: 'โน้ต', text: ' บรีฟ ' }]);
  assert.deepEqual(r.map((x) => [x.ref, !!x.pdf, x.text]), [[1, true, undefined], [2, false, 'ข้อมูล'], [3, false, 'บรีฟ']]); assert.ok(r[0].pdf!.startsWith('JVBERi'));
  assert.deepEqual(await forAi(db, u, undefined), []); await assert.rejects(forAi(db, u, 'x'), bad(400)); await assert.rejects(forAi(db, u, [{ text: ' ' }]), bad(400)); await assert.rejects(forAi(db, u, Array(11).fill({ text: 'a' })), bad(413));
});
test('Passcode: ตั้ง ตรวจ เปลี่ยน และเก็บแบบ scrypt', async () => {
  const u = await person(), go = (b: any, fresh = false) => guardDo(db, u, { ws: 'w1', ...b }, fresh); assert.deepEqual(await guardState(db, u, 'w1'), { set: false, entry: false, wait: 0 });
  await assert.rejects(go({ do: 'check', pin: '0123' }), bad(404)); await assert.rejects(go({ do: 'set', pin: '1112' }), bad(400, 'weak')); await assert.rejects(go({ do: 'set', pin: '12' }), bad(400, 'pin')); await assert.rejects(go({ do: 'x' }), bad(400));
  assert.equal((await go({ do: 'set', pin: '0123' })).set, true); assert.match((await db.query('select hash from eco_guard_pins where owner_id = $1', [u])).rows[0].hash, /^scrypt\$/); assert.equal((await go({ do: 'check', pin: '0123' })).ok, true);
  await assert.rejects(go({ do: 'set', pin: '4567' }), bad(409, 'exists')); await assert.rejects(go({ do: 'set', pin: '4567', old: '9876' }), bad(403, 'wrong')); assert.equal((await go({ do: 'set', pin: '4567', old: '0123' })).ok, true); await assert.rejects(go({ do: 'check', pin: '0123' }), bad(403));
  assert.equal((await go({ do: 'entry', on: true })).entry, true); await assert.rejects(go({ do: 'entry', on: false, old: '0000' }), bad(403)); assert.equal((await go({ do: 'entry', on: false, old: '4567' })).entry, false);
  await assert.rejects(go({ do: 'remove' }), bad(400)); await assert.rejects(go({ do: 'remove', old: '9876' }), bad(403)); assert.equal((await go({ do: 'remove', old: '4567' })).set, false); await assert.rejects(go({ do: 'remove', old: '4567' }), bad(404)); await go({ do: 'set', pin: '4567' });
  await assert.rejects(go({ do: 'reset' }), bad(403, 'signin')); assert.equal((await go({ do: 'reset' }, true)).set, false);
});
test('Passcode: กดพร้อมกัน 40 ครั้ง เดาได้ไม่เกิน 5 แล้วพัก และพักนานขึ้น', async () => {
  const u = await person(), go = (pin: string) => guardDo(db, u, { ws: 'w1', do: 'check', pin }, false); await guardDo(db, u, { ws: 'w1', do: 'set', pin: '0123' }, false);
  const r = await Promise.allSettled(Array.from({ length: 40 }, () => go('9876'))), st = r.map((x: any) => x.reason.status); assert.equal(st.filter((x) => x === 403).length, 5); assert.equal(st.filter((x) => x === 429).length, 35);
  await assert.rejects(go('0123'), bad(429)); const w = async () => (await guardState(db, u, 'w1')).wait; assert.ok(await w() > 800 && await w() <= 900);
  await db.query("update eco_guard_pins set locked_until = now() - interval '1 second' where owner_id = $1", [u]); for (let i = 0; i < 5; i++) await assert.rejects(go('9876')); assert.ok(await w() > 3500);
  await db.query("update eco_guard_pins set locked_until = now() - interval '1 second' where owner_id = $1", [u]); assert.equal((await go('0123')).ok, true); assert.equal((await db.query('select fails from eco_guard_pins where owner_id = $1', [u])).rows[0].fails, 0);
});
test('Passcode: รหัสเดิมจากเบราว์เซอร์ใช้ต่อได้ แล้วเปลี่ยนเป็น scrypt', async () => {
  const u = await person(), hash = createHash('sha256').update('hoose:hoose:3570').digest('hex'); await db.query('update eco_app_state set data = $2 where account_id = $1', [u, JSON.stringify({ list: [{ id: 'hoose', name: 'x' }], spaces: { hoose: { lock: { hash, entry: true, at: 1 } } } })]);
  assert.deepEqual(await guardState(db, u, 'hoose'), { set: true, entry: true, wait: 0 }); await assert.rejects(guardDo(db, u, { ws: 'hoose', do: 'check', pin: '1234' }, false), bad(403)); assert.equal((await guardDo(db, u, { ws: 'hoose', do: 'check', pin: '3570' }, false)).ok, true);
  assert.match((await db.query('select hash from eco_guard_pins where owner_id = $1', [u])).rows[0].hash, /^scrypt\$/); assert.equal((await guardDo(db, u, { ws: 'hoose', do: 'check', pin: '3570' }, false)).ok, true);
  assert.equal((await db.query("select data->'spaces'->'hoose'->'lock' ? 'hash' as h from eco_app_state where account_id = $1", [u])).rows[0].h, false);
  await guardDo(db, u, { ws: 'hoose', do: 'reset' }, true); assert.equal((await guardState(db, u, 'hoose')).set, false);
});
test('Passcode: สมาชิกใส่รหัสได้ แต่ตั้งหรือรีเซ็ตไม่ได้', async () => { const u = await person(), m = await person(), p = await join(u, 'w1', m); await guardDo(db, u, { ws: 'w1', do: 'set', pin: '0123' }, false); assert.equal((await guardDo(db, m, { ws: p, do: 'check', pin: '0123' }, false)).ok, true); for (const b of [{ do: 'set', pin: '4567', old: '0123' }, { do: 'entry', on: true }, { do: 'reset' }]) await assert.rejects(guardDo(db, m, { ws: p, ...b }, true), bad(403, 'owner')); });
test('ปัญหา: มาจากข้อมูลจริง แยกบัญชี และว่างเมื่อไม่มี', async () => {
  const u = await person(), v = await person(), me = { id: u, plan: 'plus' }; assert.deepEqual(await problems(db, me, 'w1'), []);
  await db.query("insert into eco_sources (account_id, workspace_id, kind, app, name, status, last_error, last_at) values ($1,'w1','link','link','ราคา','error','เว็บตอบ 404', now()), ($1,'w2','link','link','อื่น','error','x', now())", [u]);
  await db.query("insert into eco_sources (account_id, workspace_id, kind, app, name, status, created_at) values ($1,'w1','webhook','line','LINE OA','wait', now() - interval '2 days'), ($1,'w1','webhook','n8n','n8n','wait', now())", [u]);
  await db.query("insert into eco_ai_calls (id, account_id, action, model, credits, held_usd, status, reason) values ('a',$1,'train','m',20,0,'refunded','timeout'), ('b',$1,'train','m',20,0,'refunded','timeout'), ('c',$2,'ask','m',2,0,'refunded','claude')", [u, v]);
  const r = await problems(db, me, 'w1'); assert.deepEqual(r.map((x) => [x.level, x.source]), [['high', 'ราคา'], ['mid', 'Claude'], ['low', 'LINE OA']]); assert.match(r[1].text, /เทรน Agent ไม่สำเร็จ 2 ครั้ง/);
  await db.query('update eco_accounts set credits_left = 0 where id = $1', [v]); assert.ok((await problems(db, { id: v, plan: 'plus' }, 'w1')).some((x) => x.id === 'credits' && x.level === 'high')); assert.ok((await problems(db, { id: await person('owner', 0), plan: 'owner' }, 'w1')).some((x) => x.id === 'ai:off'));
});
