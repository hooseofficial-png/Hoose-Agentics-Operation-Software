import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';
import { listSubs, thisMonth } from '../src/subs.ts';
import { setRule } from '../src/receipts.ts';
import { takeBill } from '../src/billhook.ts';
import { setMouse, mouseSubs } from '../src/mouse.ts';

const base = process.env.TEST_DATABASE_URL ?? '', name = 'subs_test_' + process.pid; let root: pg.Pool, db: pg.Pool;
const person = async () => { const id = randomUUID(); await db.query("insert into eco_accounts (id, plan, credits_left) values ($1,'free',0)", [id]); return id; };

before(async () => {
  assert.match(base, /localhost|127\.0\.0\.1/, 'ทดสอบกับฐานข้อมูลในเครื่องเท่านั้น'); root = new pg.Pool({ connectionString: base }); await root.query('create database ' + name);
  const u = new URL(base); u.pathname = '/' + name; db = new pg.Pool({ connectionString: u.toString() });
  for (const f of ['001_ai_credits', '003_app', '004_sources', '005_oauth', '019_subscriptions', '019_subscriptions', '020_receipts', '020_receipts', '023_receipt_signals', '023_receipt_signals', '006_party', '021_members']) await db.query(readFileSync(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'));
});
after(async () => { await db.end(); await root.query('drop database ' + name); await root.end(); });

test('schema: เปิด RLS', async () => { assert.equal((await db.query("select relrowsecurity from pg_class where relname = 'eco_subscriptions'")).rows[0].relrowsecurity, true); });

test('รายการที่เคยจดเองไม่ถูกนับและไม่ถูกลบ · ไม่มีใบเสร็จ = ยอด 0', async () => {
  const me = await person(); await db.query("insert into eco_subscriptions (account_id, name, amount, currency, period) values ($1, 'x', 20, 'USD', 'month')", [me]);
  const r = await listSubs(db, me); assert.deepEqual(r.total, { THB: 0, USD: 0 }); assert.equal('items' in r, false); assert.equal(r.month, thisMonth());
  assert.equal((await db.query('select 1 from eco_subscriptions where account_id = $1', [me])).rowCount, 1);
});

const hookFor = async (me: string) => (await db.query("insert into eco_sources (account_id, workspace_id, kind, app, name, token, status) values ($1,'w','webhook','billing','Webhook บิล',$2,'wait') returning id, account_id", [me, randomUUID()])).rows[0];

test('Webhook บิล: นับรายเดือน ส่งซ้ำไม่นับซ้ำ ไม่เก็บ payload', async () => {
  const me = await person(), s = await hookFor(me);
  const body = JSON.stringify({ app: 'Acme', amount: 12.5, currency: 'usd', monthly: true, ref: 'in_1', secret: 'x' });
  await takeBill(db, s, body); await takeBill(db, s, body);
  const r = await listSubs(db, me); assert.equal(r.total.USD, 12.5); assert.equal(r.vendors[0].name, 'Acme');
  assert.equal((await db.query('select 1 from eco_source_items where source_id = $1', [s.id])).rowCount, 0);
});

test('Webhook บิล: ข้อมูลผิด = 400 ไม่บันทึก', async () => {
  const me = await person(), s = await hookFor(me);
  for (const b of ['x', '{}', '{"app":"A","amount":-1,"currency":"USD"}', '{"app":"A","amount":1,"currency":"EUR"}', '{"app":"A","status":"ok"}', '{"app":"A","date":"2001-01-01"}', '{"app":"A","due":"soon"}'])
    await assert.rejects(takeBill(db, s, b), (e: any) => e.status === 400, b);
  assert.equal((await db.query('select 1 from eco_receipts where account_id = $1', [me])).rowCount, 0);
});

test('Mouse: เห็นยอดเฉพาะเมื่อเปิดสิทธิ์ และไม่เห็นใน Workspace ที่มีคนอื่น', async () => {
  const me = await person(), s = await hookFor(me); await takeBill(db, s, '{"app":"Acme","amount":99,"currency":"THB","monthly":true}');
  const at = { owner: me, space: 'w', mine: true, role: 'owner' as const, id: 'x', name: 'w' };
  assert.equal(await mouseSubs(db, me, at), null);
  await setMouse(db, me, true); await setMouse(db, me, true);
  assert.equal((await mouseSubs(db, me, at))!.total.THB, 99);
  assert.equal(await mouseSubs(db, me, { ...at, mine: false }), null);
  await db.query("insert into eco_party_members (owner_id, space_id, member_id, role) values ($1,'w',$2,'view')", [me, await person()]);
  assert.equal(await mouseSubs(db, me, at), null);
  await setMouse(db, me, false); assert.equal(await mouseSubs(db, me, { ...at, space: 'other' }), null);
});

test('แถวที่อ่านด้วยกฎชุดเก่าไม่ถูกนับจนกว่าจะอ่านใหม่', async () => {
  const me = await person(), s = await hookFor(me); await takeBill(db, s, '{"app":"Acme","amount":50,"currency":"THB","monthly":true}');
  await db.query('update eco_receipts set v = 1 where account_id = $1', [me]); assert.equal((await listSubs(db, me)).total.THB, 0);
});

test('Webhook กับอีเมล: เลขอ้างอิงต่างกันนับสองรายการ ไม่มีเลขนับครั้งเดียว', async () => {
  const run = async (ref: string) => {
    const me = await person(), s = await hookFor(me); await takeBill(db, s, JSON.stringify({ app: 'Acme', amount: 10, currency: 'USD', monthly: true, ref: 'A1' }));
    await db.query("insert into eco_receipts (source_id, msg_id, account_id, kind, vendor, vendor_key, amount, currency, ref, paid_at, v) values ($1,'mail1',$2,'receipt','Acme','acme@webhook',10,'USD',$3,now(),2)", [s.id, me, ref]);
    return (await listSubs(db, me)).total.USD;
  };
  assert.equal(await run('B2'), 20); assert.equal(await run(''), 10); assert.equal(await run('A1'), 10);
});

test('Webhook ส่ง ref เดิมซ้ำ ได้รหัสแถวเดียวกับรุ่นก่อน ยอดไม่เพิ่ม', async () => {
  const me = await person(), s = await hookFor(me), body = JSON.stringify({ app: 'Acme', amount: 10, currency: 'USD', monthly: true, ref: ' in_1 ' });
  const before = 'wh-' + createHash('sha256').update(['acme', 'paid', ' in_1 '].join('|')).digest('hex').slice(0, 40);
  await takeBill(db, s, body); await takeBill(db, s, body);
  assert.deepEqual((await db.query('select msg_id, ref from eco_receipts where account_id = $1', [me])).rows, [{ msg_id: before, ref: 'IN_1' }]);
});

test('อีเมลสองรายการ + Webhook ไม่มี ref หนึ่งรายการ ต้องเหลือสอง ไม่ว่ามาลำดับไหน', async () => {
  const now = new Date('2026-12-20T05:00:00Z');
  for (const hookHoursAgo of [0, 3]) {
    const me = await person(), s = await hookFor(me);
    await takeBill(db, s, JSON.stringify({ app: 'Acme', amount: 10, currency: 'USD', monthly: true, date: new Date(+now - hookHoursAgo * 3600_000).toISOString() }), now);
    for (const [id, h] of [['mail1', 1], ['mail2', 2]] as const) await db.query("insert into eco_receipts (source_id, msg_id, account_id, kind, vendor, vendor_key, amount, currency, paid_at, v) values ($1,$2,$3,'receipt','Acme','acme@webhook',10,'USD',$4,2)", [s.id, id, me, new Date(+now - h * 3600_000)]);
    assert.equal((await listSubs(db, me, now)).total.USD, 20);
  }
});

test('เมลจริงกับ Webhook ร้านเดียวกัน สลับลำดับนำเข้าได้ยอดเดียว คงบัตร · ร้านชื่อคล้ายกันไม่รวม', async () => {
  const now = new Date('2026-12-20T05:00:00Z'), at = new Date(+now - 3600_000);
  for (const ref of ['in_9', '']) for (const hookFirst of [true, false]) for (const mailShift of [-7200_000, 0, 1800_000]) {
    const me = await person(), s = await hookFor(me);
    const gmail = (await db.query("insert into eco_sources (account_id, workspace_id, kind, app, name, token, status) values ($1,'w','oauth','gmail','Gmail · test',$2,'ok') returning id", [me, randomUUID()])).rows[0].id;
    const mail = (vendor: string, key: string, amount: number, r: string) => db.query("insert into eco_receipts (source_id, msg_id, account_id, kind, vendor, vendor_key, amount, currency, ref, paid_at, v) values ($1,$2,$3,'receipt',$4,$5,$6,'USD',$7,$8,2)", [gmail, randomUUID(), me, vendor, key, amount, r.toUpperCase(), new Date(+at + mailShift)]);
    const hook = () => takeBill(db, s, JSON.stringify({ app: 'Acme', amount: 10, currency: 'USD', monthly: true, ref, card: '4242', date: at.toISOString() }), now);
    if (hookFirst) { await hook(); await mail('Acme', 'acme@acme.com', 10, ref); } else { await mail('Acme', 'acme@acme.com', 10, ref); await hook(); }
    await mail('Acme Cloud', 'acme cloud@acmecloud.com', 10, '');
    const r = await listSubs(db, me, now), acme = r.vendors.filter((v) => v.name.startsWith('Acme'));
    assert.equal(r.total.USD, 10, ref + ' hookFirst=' + hookFirst); assert.deepEqual(acme.map((v) => v.name).sort(), ['Acme', 'Acme Cloud']); assert.deepEqual(acme.find((v) => v.name === 'Acme')!.cards, ['•••• 4242']);
  }
});

const boxFor = async (me: string) => (await db.query("insert into eco_sources (account_id, workspace_id, kind, app, name, token, status) values ($1,'w','oauth','gmail','Gmail · test',$2,'ok') returning id", [me, randomUUID()])).rows[0].id;
const mailRow = (box: string, me: string, domain: string, at: Date) => db.query("insert into eco_receipts (source_id, msg_id, account_id, kind, vendor, vendor_key, amount, currency, paid_at, monthly, v) values ($1,$2,$3,'receipt','Acme',$4,10,'USD',$5,true,2)", [box, randomUUID(), me, 'acme@' + domain, at]);

test('กฎที่ตั้งตอนมีแต่ Webhook: กลับอัตโนมัติหลังมีเมลแล้วต้องไม่ค้าง', async () => {
  const now = new Date('2026-12-20T05:00:00Z'), me = await person(), s = await hookFor(me);
  await takeBill(db, s, '{"app":"Acme","amount":10,"currency":"USD","monthly":true}', now);
  await setRule(db, me, { key: 'acme@webhook', rule: 'no' });
  await mailRow(await boxFor(me), me, 'acme.com', now);
  assert.equal((await listSubs(db, me, now)).total.USD, 0);
  await setRule(db, me, { key: 'acme@acme.com', rule: '' }, now);
  assert.equal((await listSubs(db, me, now)).total.USD, 10);
});

test('ร้านชื่อเดียวกันสองโดเมน: Webhook ไม่เลือกโดเมนเอง ไม่ว่ามาก่อนหรือหลัง', async () => {
  const now = new Date('2026-12-20T05:00:00Z');
  for (const hookFirst of [true, false]) {
    const me = await person(), s = await hookFor(me), box = await boxFor(me);
    const hook = () => takeBill(db, s, '{"app":"Acme","amount":10,"currency":"USD","monthly":true}', now);
    if (hookFirst) await hook();
    await mailRow(box, me, 'acme.com', now); await mailRow(box, me, 'acme.io', now);
    if (!hookFirst) await hook();
    assert.deepEqual((await listSubs(db, me, now)).vendors.map((v) => v.key).sort(), ['acme@acme.com', 'acme@acme.io', 'acme@webhook']);
  }
});

test('สองโดเมน: reset ร้านหนึ่งไม่ล้างคำสั่งไม่นับของ Webhook ทั้งสองลำดับนำเข้า', async () => {
  const now = new Date('2026-12-20T05:00:00Z');
  for (const hookFirst of [true, false]) {
    const me = await person(), s = await hookFor(me), box = await boxFor(me);
    const hook = () => takeBill(db, s, '{"app":"Acme","amount":10,"currency":"USD","monthly":true}', now);
    if (hookFirst) await hook();
    await mailRow(box, me, 'acme.com', now); await mailRow(box, me, 'acme.io', now);
    if (!hookFirst) await hook();
    await setRule(db, me, { key: 'acme@webhook', rule: 'no' }, now);
    await setRule(db, me, { key: 'acme@acme.com', rule: '' }, now);
    assert.equal((await listSubs(db, me, now)).total.USD, 20);
  }
});

test('ร้านเดิมย้ายโดเมน: reset โดเมนเก่าที่พ้นช่วงแล้วไม่ล้างคำสั่งไม่นับของ Webhook ที่เข้าร้านโดเมนใหม่', async () => {
  const now = new Date('2026-12-20T05:00:00Z'), me = await person(), s = await hookFor(me), box = await boxFor(me);
  await mailRow(box, me, 'acme.old', new Date('2026-03-01T05:00:00Z')); await mailRow(box, me, 'acme.new', now);
  await takeBill(db, s, '{"app":"Acme","amount":10,"currency":"USD","monthly":true}', now);
  await setRule(db, me, { key: 'acme@webhook', rule: 'no' }, now); assert.equal((await listSubs(db, me, now)).total.USD, 0);
  await setRule(db, me, { key: 'acme@acme.old', rule: '' }, now); assert.equal((await listSubs(db, me, now)).total.USD, 0);
  await setRule(db, me, { key: 'acme@acme.new', rule: '' }, now); assert.equal((await listSubs(db, me, now)).total.USD, 10);
});
