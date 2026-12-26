import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { createUser, verified, googleUser, passUser, makeToken, verifyLink, resetLink, limit, ipOf, settings, saveSettings, overview, okEmail, okPass, tidy, FREE, TERMS } from '../src/account.ts';
import { sendMail, mailReady } from '../src/mail.ts';
import { problems } from '../src/problems.ts';

// Postgres จริง (ฐานแยกของไฟล์นี้) · อีเมลส่งเข้า server จำลองในเครื่องเท่านั้น
process.env.TOKEN_KEY = 'test-only-key-'.repeat(4);
import { planOf } from '../src/owner.ts';
import { access, accessOf, accessFor, invite, uninvite, setClosed } from '../src/access.ts';
const base = process.env.TEST_DATABASE_URL ?? '', name = 'account_test_' + process.pid, OWNER = 'boss@hoose.test'; let root: pg.Pool, db: pg.Pool, box: Server, got: any[] = [], reply = 200, env: any;
const sql = (f: string) => db.query(readFileSync(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'));
const mk = (email = randomUUID() + '@t.co', x: any = {}) => createUser(db, { email, name: 'ทดสอบ', pw: 'password-1', owner: OWNER, ...x });
const acct = async (id: string) => (await db.query('select plan, credits_left from eco_accounts where id = $1', [id])).rows[0];
const session = (id: string) => db.query("insert into eco_user_sessions (token_hash, user_id, expires_at) values ($1,$2, now() + interval '1 day')", [randomUUID(), id]);
const err = (status: number, code?: string) => (e: any) => e.status === status && (!code || e.code === code);
let oldId: string;

before(async () => {
  assert.match(base, /localhost|127\.0\.0\.1/, 'ทดสอบกับฐานข้อมูลในเครื่องเท่านั้น'); root = new pg.Pool({ connectionString: base }); await root.query('create database ' + name);
  const u = new URL(base); u.pathname = '/' + name; db = new pg.Pool({ connectionString: u.toString() });
  for (const f of ['001_ai_credits', '003_app', '004_sources', '005_oauth', '006_party', '007_ai_result', '008_quasar', '009_quasar_link', '010_files_guard']) await sql(f);
  // บัญชีที่มีอยู่ก่อนอัปเดต: ได้ 100 credits ไปแล้ว
  oldId = randomUUID(); await db.query("insert into eco_accounts (id, plan, credits_left) values ($1,'free',40)", [oldId]); await db.query("insert into eco_users (id, email, name, pass_hash) values ($1,'old.user@gmail.com','เดิม','x')", [oldId]);
  await sql('011_auth'); await sql('011_auth'); await sql('014_workspace_map'); await sql('021_members'); await sql('033_private_access'); assert.equal((await settings(db)).private_mode, true, 'เริ่มที่ปิด'); await db.query('update eco_auth_settings set private_mode = false'); await sql('033_private_access'); assert.equal((await settings(db)).private_mode, false, 'รันซ้ำไม่ทับค่าที่ตั้ง');
  box = createServer((q, r) => { let t = ''; q.on('data', (d) => (t += d)).on('end', () => { got.push({ url: q.url, auth: q.headers.authorization, b: JSON.parse(t) }); r.writeHead(reply, { 'content-type': 'application/json' }).end('{"id":"1"}'); }); }); await new Promise<void>((f) => box.listen(0, '127.0.0.1', f));
  env = { RESEND_API_KEY: 'test-only', MAIL_FROM: 'QUARK <no-reply@t.co>', RESEND_BASE_URL: 'http://127.0.0.1:' + (box.address() as any).port };
});
after(async () => { box.close(); await db.end(); await root.query('drop database ' + name); await root.end(); });

test('schema: RLS เปิดครบ และรันซ้ำได้', async () => {
  const r = (await db.query("select relrowsecurity from pg_class where relname in ('eco_free_grants','eco_auth_tokens','eco_rate','eco_auth_settings')")).rows; assert.equal(r.length, 4); assert.ok(r.every((x) => x.relrowsecurity));
  assert.equal((await db.query('select count(*)::int n from eco_auth_settings')).rows[0].n, 1); await assert.rejects(db.query('insert into eco_auth_settings (one) values (false)'));
});
test('บัญชีเดิม: ไม่ได้ credits ซ้ำเมื่อยืนยันอีเมล', async () => { assert.equal((await verified(db, oldId)).credits, 0); assert.equal((await acct(oldId)).credits_left, 40); });
test('สมัครใหม่: ยังไม่มี credits จนกว่าจะยืนยัน แล้วได้ 100 ครั้งเดียว', async () => {
  const id = await mk(undefined, { terms: TERMS }); assert.deepEqual(await acct(id), { plan: 'free', credits_left: 0 }); await db.query(`insert into eco_app_state (account_id, data) values ($1, '{"list":[{"id":"w1","name":"x"}],"spaces":{"w1":{}}}')`, [id]);
  assert.deepEqual((await problems(db, { id, plan: 'free' }, 'w1')).map((x) => x.id), ['verify']); const u = (await db.query('select terms_version, terms_at, verified_at from eco_users where id=$1', [id])).rows[0]; assert.equal(u.terms_version, TERMS); assert.ok(u.terms_at); assert.equal(u.verified_at, null);
  const r = await Promise.all(Array.from({ length: 8 }, () => verified(db, id, OWNER))); assert.equal(r.reduce((n, x) => n + x.credits, 0), FREE); assert.equal((await acct(id)).credits_left, FREE); assert.deepEqual(await problems(db, { id, plan: 'free' }, 'w1'), []);
});
test('คนเดิมใช้ +tag หรือจุดของ Gmail ไม่ได้ credits เพิ่ม', async () => {
  const a = await mk('hoose.team@gmail.com'), b = await mk('hooseteam+1@gmail.com'), c = await mk('h.o.o.s.e.team@googlemail.com'), d = await mk('hoose.team@other.co'), e = await mk('hooseteam@other.co');
  assert.deepEqual([(await verified(db, a)).credits, (await verified(db, b)).credits, (await verified(db, c)).credits, (await verified(db, d)).credits, (await verified(db, e)).credits], [100, 0, 0, 100, 100]);
});
test('ลบบัญชีแล้วสมัครใหม่ ไม่ได้ credits ซ้ำ', async () => { const e = 'again@t.co', a = await mk(e); await verified(db, a); await db.query('delete from eco_accounts where id=$1', [a]); const b = await mk(e); assert.equal((await verified(db, b)).credits, 0); });
test('Q-03: สิทธิ์เจ้าของมาจากรายชื่อ + อีเมลยืนยันแล้ว ไม่เขียนลงฐาน', async () => {
  const id = await mk(OWNER.toUpperCase()), of = async (raw?: string) => planOf(db, id, raw);
  assert.equal(await of(OWNER), 'free', 'ยังไม่ยืนยัน');
  assert.equal((await verified(db, id)).credits, FREE); assert.deepEqual(await acct(id), { plan: 'free', credits_left: FREE });
  assert.equal(await of(OWNER), 'owner'); assert.equal(await of(' a@t.co , ' + OWNER.toUpperCase() + ' '), 'owner');
  for (const raw of ['', ' , ', 'other@t.co', OWNER.slice(1), 'x' + OWNER]) assert.equal(await of(raw), 'free', JSON.stringify(raw));
  await db.query("update eco_users set verified_at = null where id = $1", [id]); assert.equal(await of(OWNER), 'free', 'หมดสถานะยืนยัน');
  assert.deepEqual(await acct(id), { plan: 'free', credits_left: FREE }, 'สลับสิทธิ์ไม่แตะแพ็กเกจหรือ credits');
});
test('Q-03: ค่า owner เก่าที่ค้างในฐานใช้ไม่ได้เมื่อไม่อยู่ในรายชื่อ และไม่ถูกเขียนทับ', async () => {
  const id = await mk(); await verified(db, id); await db.query("update eco_accounts set plan = 'owner' where id = $1", [id]);
  assert.equal(await planOf(db, id, OWNER), 'free'); assert.equal((await overview(db)).recent.find((u: any) => u.plan === 'owner'), undefined); assert.equal((await acct(id)).plan, 'owner');
});
test('Q-03: ถอยด้วยการล้างรายชื่อ ไม่มีใครได้สิทธิ์เพิ่ม และข้อมูลในฐานไม่เปลี่ยน', async () => {
  const [old, next, member] = [await mk('was-owner@t.co'), await mk('new-owner@t.co'), await mk('member@t.co')];
  for (const id of [old, next, member]) await verified(db, id);
  await db.query("update eco_accounts set plan = 'owner' where id = $1", [old]);
  const rows = async () => Promise.all([old, next, member].map(acct)), of = async (raw: string) => Promise.all([old, next, member].map((id) => planOf(db, id, raw))), was = await rows();
  assert.deepEqual(await of('new-owner@t.co'), ['free', 'owner', 'free']); assert.deepEqual(await of(''), ['free', 'free', 'free']); assert.deepEqual(await rows(), was);
});
test('ปิดรับสมัคร โควตาต่อวัน และอีเมลซ้ำ', async () => {
  await saveSettings(db, { open: false }); await assert.rejects(mk(), err(403, 'closed')); await assert.rejects(googleUser(db, { email: 'new@g.co', name: 'n' }), err(403, 'closed')); await saveSettings(db, { open: true });
  const n = (await overview(db)).counts.today; await saveSettings(db, { cap: n + 2 }); const r = await Promise.allSettled(Array.from({ length: 6 }, () => mk())); assert.equal(r.filter((x) => x.status === 'fulfilled').length, 2); assert.ok(r.filter((x) => x.status === 'rejected').every((x: any) => x.reason.code === 'day_cap'));
  await saveSettings(db, { cap: 5000 }); await mk('Dup@t.co'); await assert.rejects(mk('dup@T.co'), err(409, 'exists'));
  await assert.rejects(saveSettings(db, { cap: -1 }), err(400)); await assert.rejects(saveSettings(db, { cap: '5' }), err(400)); await assert.rejects(saveSettings(db, { open: 'no' }), err(400)); await assert.rejects(saveSettings(db, { contact: 'x' }), err(400)); assert.equal((await settings(db)).signup_day_cap, 5000);
  const o = await overview(db); assert.ok(o.recent.length <= 10 && o.recent[0].email && !('pass_hash' in o.recent[0]));
});
test('สมัครพร้อมกันด้วยอีเมลเดียวกัน ได้บัญชีเดียว', async () => { const r = await Promise.allSettled(Array.from({ length: 6 }, () => mk('race@t.co'))); assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1); assert.equal((await db.query("select count(*)::int n from eco_workspaces w join eco_users u on u.id = w.owner_id where u.email='race@t.co'")).rows[0].n, 1); });
test('ลิงก์ยืนยัน: ใช้ครั้งเดียว หมดอายุ ผิดชนิด และลิงก์ใหม่แทนลิงก์เก่า', async () => {
  const id = await mk(), t1 = await makeToken(db, id, 'verify'), t2 = await makeToken(db, id, 'verify'); assert.ok(!(await db.query('select 1 from eco_auth_tokens where token_hash = $1', [t2])).rowCount);
  await assert.rejects(verifyLink(db, t1), err(410)); await assert.rejects(resetLink(db, t2, 'new-password'), err(410)); assert.equal((await verifyLink(db, t2)).credits, 100); await assert.rejects(verifyLink(db, t2), err(410));
  const t3 = await makeToken(db, id, 'verify'); await db.query("update eco_auth_tokens set expires_at = now() - interval '1 second' where user_id=$1", [id]); await assert.rejects(verifyLink(db, t3), err(410)); for (const x of [null, '', 'x', { a: 1 }, 'a'.repeat(43)]) await assert.rejects(verifyLink(db, x), err(410));
});
test('ลืมรหัส: รหัสเก่าใช้ไม่ได้ ออกทุกเครื่อง ปลดล็อก และรหัสสั้นไม่กินลิงก์', async () => {
  const e = randomUUID() + '@t.co', id = await mk(e); await session(id); await session(id); for (let i = 0; i < 5; i++) await assert.rejects(passUser(db, e, 'wrong'), err(401)); await assert.rejects(passUser(db, e, 'password-1'), err(429, 'locked'));
  const t = await makeToken(db, id, 'reset'); await assert.rejects(resetLink(db, t, 'short'), err(400)); assert.equal(await resetLink(db, t, 'password-2'), id); await assert.rejects(resetLink(db, t, 'password-3'), err(410));
  assert.equal((await db.query('select 1 from eco_user_sessions where user_id=$1', [id])).rowCount, 0); await assert.rejects(passUser(db, e, 'password-1'), err(401)); assert.equal(await passUser(db, e.toUpperCase(), 'password-2'), id); assert.equal((await acct(id)).credits_left, 100);
});
test('Google: สมัครให้ทันทีและยืนยันแล้ว · เข้าซ้ำได้บัญชีเดิม', async () => { const a = await googleUser(db, { email: 'Goo@g.co', name: 'กู' }); assert.ok(a.fresh && !a.reclaimed); assert.equal((await acct(a.id)).credits_left, 100); const b = await googleUser(db, { email: 'goo@g.co', name: 'กู' }); assert.deepEqual(b, { id: a.id, fresh: false, reclaimed: false }); assert.equal((await acct(a.id)).credits_left, 100); });
test('Google: คนอื่นแอบสมัครด้วยอีเมลเราไว้ก่อน จะเข้าต่อไม่ได้', async () => {
  const id = await mk('victim@g.co', { pw: 'attacker-pass' }); await session(id); const r = await googleUser(db, { email: 'victim@g.co', name: 'v' }); assert.deepEqual(r, { id, fresh: false, reclaimed: true });
  await assert.rejects(passUser(db, 'victim@g.co', 'attacker-pass'), err(401)); assert.equal((await db.query('select 1 from eco_user_sessions where user_id=$1', [id])).rowCount, 0);
  // ยืนยันแล้ว: เข้าด้วย Google ไม่แตะรหัสและ session
  const e = 'safe@g.co', s = await mk(e); await verified(db, s); await session(s); assert.equal((await googleUser(db, { email: e, name: 's' })).reclaimed, false); assert.equal(await passUser(db, e, 'password-1'), s); assert.equal((await db.query('select 1 from eco_user_sessions where user_id=$1', [s])).rowCount, 1);
});
test('จำกัดจำนวนครั้ง: กดพร้อมกันก็ไม่เกิน เริ่มใหม่เมื่อหมดช่วง และไม่เก็บ IP จริง', async () => {
  const r = await Promise.allSettled(Array.from({ length: 20 }, () => limit(db, 'x', '1.2.3.4', 5, 60))); assert.equal(r.filter((x) => x.status === 'fulfilled').length, 5); await limit(db, 'x', '1.2.3.5', 5, 60); await assert.rejects(limit(db, 'x', '1.2.3.4', 5, 60), err(429, 'too_many'));
  assert.equal((await db.query("select 1 from eco_rate where key like '%1.2.3%'")).rowCount, 0); await db.query("update eco_rate set until = now() - interval '2 days'"); await limit(db, 'x', '1.2.3.4', 5, 60); await tidy(db); assert.equal((await db.query('select 1 from eco_rate')).rowCount, 1);
  const h = (o: any) => ({ get: (k: string) => o[k] ?? null }); assert.equal(ipOf(h({ 'x-real-ip': '9.9.9.9', 'x-forwarded-for': '1.1.1.1' })), '9.9.9.9'); assert.equal(ipOf(h({ 'x-forwarded-for': '1.1.1.1, 2.2.2.2' })), '1.1.1.1'); assert.equal(ipOf(h({ 'x-real-ip': '2001:db8:1:2:aaaa::1' })), ipOf(h({ 'x-real-ip': '2001:db8:1:2:bbbb::9' }))); assert.equal(ipOf(h({})), 'local');
});
test('ตรวจรูปแบบอีเมลและรหัสผ่าน', () => { for (const e of ['a@b.co', 'a.b+c@d.co.th']) assert.ok(okEmail(e)); for (const e of ['', 'a', 'a@b', 'a b@c.co', 'a@@b.co', 'x'.repeat(65) + '@b.co']) assert.ok(!okEmail(e), e); assert.ok(okPass('12345678')); for (const p of ['1234567', 'x'.repeat(201), null, 12345678]) assert.ok(!okPass(p)); });
test('อีเมล: ส่งจริงผ่าน API หนี HTML และบอกเมื่อส่งไม่ได้', async () => {
  const m = { to: 'a@t.co', subject: 's', lines: ['<b>x</b>'], button: 'กด', url: 'https://q.co/verify#abc' }; got = []; await sendMail(env, m); assert.equal(got[0].url, '/emails'); assert.equal(got[0].auth, 'Bearer test-only'); assert.deepEqual(got[0].b.to, ['a@t.co']); assert.match(got[0].b.html, /&lt;b&gt;/); assert.match(got[0].b.text, /verify#abc/);
  reply = 500; await assert.rejects(sendMail(env, m), err(502, 'mail')); reply = 200; await assert.rejects(sendMail({}, m), err(503, 'mail_off')); assert.equal(mailReady({ RESEND_API_KEY: 'x' }), false);
});
test('ปิดเว็บ: สมัครได้เฉพาะอีเมลที่ได้รับเชิญหรือเจ้าของ ทั้งรหัสผ่านและ Google', async () => {
  const boss = await mk('admin@t.co'), old = await mk('old@t.co'); await setClosed(db, true);
  try {
    await assert.rejects(mk('stranger@t.co'), err(403, 'private')); await assert.rejects(googleUser(db, { email: 'stranger@t.co', name: 's' }, OWNER), err(403, 'private'));
    assert.equal((await db.query("select 1 from eco_users where email = 'stranger@t.co'")).rowCount, 0);
    assert.equal(await invite(db, boss, [' Team@T.co ', 'team@t.co', 'google@t.co']), 2); assert.equal(await invite(db, boss, ['team@t.co']), 0);
    const id = await mk('TEAM@t.co'); assert.equal(await accessFor(db, id, OWNER), 'verify', 'รู้แค่ว่าใครได้รับเชิญยังเข้าไม่ได้'); await verified(db, id); assert.equal(await accessFor(db, id, OWNER), 'in');
    assert.equal(await accessFor(db, (await googleUser(db, { email: 'google@t.co', name: 'g' }, OWNER)).id, OWNER), 'in');
    await verified(db, old); assert.equal(await accessFor(db, old, OWNER), 'out', 'บัญชีเดิมต้องได้รับเชิญด้วย'); assert.equal(await accessFor(db, old, 'old@t.co'), 'in', 'เจ้าของเข้าได้เสมอ');
    const a = await access(db, 'admin@t.co'); assert.equal(a.closed, true); assert.deepEqual(a.invites.map((i: any) => [i.email, i.verified]).sort(), [['google@t.co', true], ['team@t.co', true]]); assert.ok(a.waiting.some((w: any) => w.email === 'old@t.co')); assert.ok(!a.waiting.some((w: any) => ['team@t.co', 'admin@t.co'].includes(w.email)));
    await uninvite(db, 'TEAM@t.co'); assert.equal(await accessFor(db, id, OWNER), 'out', 'เอาออกแล้วมีผลทันที'); await assert.rejects(uninvite(db, 'team@t.co'), err(404));
    await setClosed(db, false); assert.equal(await accessFor(db, id, OWNER), 'in');
  } finally { await setClosed(db, false); }
  for (const x of [null, [], ['x'], ['a@t.co', 'bad'], Array(51).fill('a@t.co')]) await assert.rejects(invite(db, boss, x), err(400)); await assert.rejects(setClosed(db, 'yes'), err(400));
  assert.equal(accessOf({ email: 'x@t.co', verified: true, closed: true, invited: false }, ''), 'out');
});
