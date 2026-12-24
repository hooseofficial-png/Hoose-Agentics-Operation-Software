import test, { before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { amountOf, readMail, plain, scan, setRule, monthStart, nameKey, claimBox } from '../src/receipts.ts';
import { listSubs } from '../src/subs.ts';
import { problems } from '../src/problems.ts';
import { sid } from '../src/space.ts';

// Gmail จำลองมีเฉพาะในเทสต์ · ฐานเป็น Postgres จริง
const base = process.env.TEST_DATABASE_URL ?? '', name = 'receipts_test_' + process.pid, NOW = new Date('2026-12-20T05:00:00Z'), real = globalThis.fetch; let root: pg.Pool, db: pg.Pool;
const b64 = (s: string) => Buffer.from(s).toString('base64url');
type M = { id: string; subject: string; from: string; text?: string; html?: string; at?: string; auth?: string; mid?: string };
const mail = (m: M) => ({ id: m.id, internalDate: String(+new Date(m.at ?? '2026-12-03T03:00:00Z')), payload: { mimeType: 'multipart/alternative', headers: [{ name: 'Subject', value: m.subject }, { name: 'From', value: m.from }, { name: 'Message-ID', value: m.mid ?? '<' + m.id + '@x>' }, { name: 'Authentication-Results', value: m.auth ?? 'mx.google.com; dkim=pass header.i=@x.com header.s=s1 header.b=abc; spf=pass (google.com: domain of b@x.com designates 1.2.3.4 as permitted sender) smtp.mailfrom=b@x.com; dmarc=pass (p=REJECT sp=REJECT dis=NONE) header.from=' + (m.from.match(/@([^@<>\s]+)>?$/)?.[1] ?? '') }], parts: [...(m.text ? [{ mimeType: 'text/plain', body: { data: b64(m.text) } }] : []), ...(m.html ? [{ mimeType: 'text/html', body: { data: b64(m.html) } }] : [])] } });
const stripe = (id: string, who: string, amt: string, at: string, no: string, mid?: string) => mail({ id, subject: `Your receipt from ${who} #${no}`, from: `"${who}" <receipts+acct_1@stripe.com>`, text: `Receipt from ${who} ${amt} Paid Receipt number ${no} Total ${amt} Amount paid ${amt}`, at, mid });
const serve = (box: Record<string, any[]>, log: string[] = []) => { globalThis.fetch = (async (u: any, init: any) => {
  const url = new URL(String(u)), list = box[init.headers.authorization.slice(7)]; log.push(url.pathname + url.search);
  if (!list) return Response.json({ error: { code: 401 } }, { status: 401 });
  const id = url.pathname.split('/messages/')[1]; if (id) return Response.json(list.find((x) => x.id === id));
  return Response.json({ messages: list.map((x) => ({ id: x.id })) }); }) as typeof fetch; };
const person = async () => { const id = randomUUID(); await db.query("insert into eco_accounts (id, plan, credits_left) values ($1,'owner',0)", [id]); return id; };
const box = async (uid: string, n: string) => ({ id: (await db.query("insert into eco_sources (account_id, workspace_id, kind, app, name) values ($1,'w','oauth','gmail',$2) returning id", [uid, 'Gmail · ' + n])).rows[0].id as string, account_id: uid });

before(async () => {
  assert.match(base, /localhost|127\.0\.0\.1/, 'ทดสอบกับฐานข้อมูลในเครื่องเท่านั้น'); root = new pg.Pool({ connectionString: base }); await root.query('create database ' + name);
  const u = new URL(base); u.pathname = '/' + name; db = new pg.Pool({ connectionString: u.toString() });
  for (const f of ['001_ai_credits', '003_app', '004_sources', '005_oauth', '006_party', '010_files_guard', '011_auth', '014_workspace_map', '019_subscriptions', '020_receipts', '020_receipts', '021_members', '023_receipt_signals', '023_receipt_signals']) await db.query(readFileSync(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'));
});
afterEach(() => { globalThis.fetch = real; });
after(async () => { await db.end(); await root.query('drop database ' + name); await root.end(); });

test('อ่านยอด: เลือกยอดที่จ่ายจริง ไม่ใช่ยอดก่อนภาษี และไม่เดาเมื่อไม่แน่ใจ', () => {
  const ok = (t: string, n: number, c: string) => assert.deepEqual([amountOf(t)?.n, amountOf(t)?.c], [n, c], t);
  ok('Subtotal $20.00 Tax $1.40 Total $21.40', 21.4, 'USD'); ok('Pro plan $20.00 Credit -$5.00 Total $15.00 Amount paid $15.00', 15, 'USD'); ok('ยอดรวม 1,284.00 บาท', 1284, 'THB'); ok('ยอดชำระ ฿599', 599, 'THB'); ok('Total: US$1,250.50', 1250.5, 'USD'); ok('Thanks! We charged 12.00 USD', 12, 'USD'); ok('Total THB 350.00', 350, 'THB');
  for (const t of ['Item A $5.00 Item B $7.00', 'Total CA$30.00', 'Total $30.00 CAD', 'Order 12345', 'Total EUR 30.00']) assert.equal(amountOf(t), null, t);
});
test('อ่านอีเมล: ชื่อผู้รับเงิน เลขที่ HTML และผู้ส่งที่ปลอม', () => {
  const a = readMail(stripe('a', 'Vercel Inc.', '$20.00', '2026-12-03T00:00:00Z', '2045-1234')); assert.deepEqual([a.vendor, a.vendor_key, a.amount, a.currency, a.ref, a.kind, a.skip], ['Vercel Inc.', 'vercel@stripe.com', 20, 'USD', '2045-1234', 'receipt', '']);
  const h = readMail(mail({ id: 'h', subject: 'ใบเสร็จรับเงิน', from: 'LINE <no-reply@line.co.th>', html: '<style>.a{b:$9}</style><td>ยอดชำระ</td><td><b>&#3647;1,500.00</b></td>' })); assert.deepEqual([h.vendor, h.vendor_key, h.amount, h.currency], ['LINE', 'line@line.co.th', 1500, 'THB']);
  assert.equal(readMail(mail({ id: 'f', subject: 'Your receipt from Vercel', from: 'Vercel <x@evil.test>', text: 'Total $900', auth: 'mx.google.com; dkim=pass header.i=@other.test; dmarc=fail' })).skip, 'sender');
  assert.equal(readMail(mail({ id: 'z', subject: 'Receipt', from: 'A <a@a.com>', text: 'Total $0.00' })).skip, 'zero'); assert.equal(readMail(mail({ id: 'p', subject: 'Invoice', from: 'A <a@a.com>', text: 'See attached PDF' })).skip, 'amount');
  assert.equal(nameKey('Anthropic, PBC'), nameKey('Anthropic Billing'));
  const t = Date.now(); plain('<style'.repeat(80_000)); plain('<'.repeat(500_000)); amountOf('1,111'.repeat(12_000)); amountOf('total '.repeat(10_000)); assert.ok(Date.now() - t < 3000, 'อีเมลแปลกต้องไม่ทำให้ค้าง');
});
test('เดือนตามเวลาไทย', () => { assert.equal(monthStart(new Date('2026-12-31T18:00:00Z')).toISOString(), '2026-12-31T17:00:00.000Z'); assert.equal(monthStart(new Date('2027-01-05T00:00:00Z'), 1).toISOString(), '2026-11-30T17:00:00.000Z'); });

test('หลายกล่อง: นับเฉพาะ Subscription ตัดฉบับซ้ำ รอบิลจากเดือนก่อน และไม่อ่านซ้ำ', async () => {
  const me = await person(), a = await box(me, 'a@g.co'), b = await box(me, 'b@g.co'), log: string[] = [];
  const inv = mail({ id: 'i1', subject: 'Invoice from Vercel Inc. #INV-0099', from: 'Vercel <billing@vercel.com>', text: 'Amount due $20.00', at: '2026-12-02T00:00:00Z' });
  serve({ A: [stripe('v12', 'Vercel Inc.', '$20.00', '2026-12-03T00:00:00Z', '2045-0012'), inv, stripe('v11', 'Vercel Inc.', '$18.00', '2026-11-03T00:00:00Z', '2045-0011'), stripe('n11', 'Neon LLC', '$19.00', '2026-11-25T00:00:00Z', '7777-0001'), mail({ id: 'shop', subject: 'ใบเสร็จ', from: 'ร้านกาแฟ <a@cafe.test>', text: 'ยอดรวม 90 บาท' })], B: [stripe('fw', 'Vercel Inc.', '$20.00', '2026-12-03T00:00:00Z', '2045-0012', '<v12@x>'), stripe('v2', 'Vercel Inc.', '$20.00', '2026-12-05T00:00:00Z', '2045-0500')] }, log);
  assert.deepEqual(await scan(db, a, 'A', NOW), { read: 5, left: 0 }); await scan(db, b, 'B', NOW);
  // ตัดสองเดือนติด = นับเอง · จ่ายครั้งเดียวและไม่มีคำเตือน = ไม่นับ จนกว่าคนสั่ง
  let r: any = await listSubs(db, me, NOW); assert.deepEqual([r.paid.USD, r.total.USD, r.total.THB], [40, 40, 0]); assert.equal(r.boxes.length, 2);
  const by = (n: string) => r.vendors.find((x: any) => x.name === n); assert.deepEqual([by('Vercel Inc.').on, by('Neon LLC').on, by('ร้านกาแฟ').on], [true, false, false]);
  await setRule(db, me, { key: 'neon@stripe.com', rule: 'month' }); r = await listSubs(db, me, NOW); assert.deepEqual([r.paid.USD, r.expected.USD, r.total.USD], [40, 19, 59]);
  await setRule(db, me, { key: 'vercel@stripe.com', rule: 'no' }); assert.equal(((await listSubs(db, me, NOW)) as any).total.USD, 19); await setRule(db, me, { key: 'vercel@stripe.com', rule: '' }); assert.equal(((await listSubs(db, me, NOW)) as any).total.USD, 59);
  const n = log.length; assert.deepEqual(await scan(db, a, 'A', NOW), { read: 0, left: 0 }); assert.equal(log.length, n + 1);
  // เลิกเชื่อมกล่อง = ใบเสร็จของกล่องนั้นหาย
  await db.query('delete from eco_sources where id = $1', [b.id]); assert.equal(((await listSubs(db, me, NOW)) as any).paid.USD, 20);
});
test('บัญชีอื่นไม่เห็นและตัดสินแทนไม่ได้ · ไม่เก็บเนื้ออีเมล', async () => {
  const me = await person(), other = await person(), a = await box(me, 'c@g.co'); serve({ A: [mail({ id: 'x', subject: 'Receipt', from: 'Acme <a@acme.com>', text: 'SECRETBODY Total $5.00' })] }); await scan(db, a, 'A', NOW);
  assert.equal(((await listSubs(db, other, NOW)) as any).vendors.length, 0); await assert.rejects(setRule(db, other, { key: 'acme@acme.com', rule: 'month' }), (e: any) => e.status === 404); await assert.rejects(setRule(db, me, { key: 'acme@acme.com', rule: 'x' }), (e: any) => e.status === 400);
  assert.doesNotMatch(JSON.stringify((await db.query('select * from eco_receipts')).rows), /SECRETBODY/); assert.equal((await db.query('select 1 from eco_source_items')).rowCount, 0);
  assert.ok((await db.query("select relrowsecurity from pg_class where relname in ('eco_receipts','eco_receipt_rules')")).rows.every((x) => x.relrowsecurity));
});
test('เกิน 40 ฉบับอ่านต่อได้ และ token หมดอายุบอกเหตุผล', async () => {
  const me = await person(), a = await box(me, 'd@g.co'); serve({ A: Array.from({ length: 45 }, (_, i) => stripe('m' + i, 'Acme', '$1.00', '2026-12-04T00:00:00Z', 'AC-0' + (1000 + i))) });
  assert.deepEqual(await scan(db, a, 'A', NOW), { read: 40, left: 5 }); assert.deepEqual(await scan(db, a, 'A', NOW), { read: 5, left: 0 }); await setRule(db, me, { key: 'acme@stripe.com', rule: 'once' }); assert.equal(((await listSubs(db, me, NOW)) as any).total.USD, 45);
  await assert.rejects(scan(db, a, 'หมดอายุ', NOW), /กดเชื่อม Gmail ใหม่/);
});

// ---- รีวิวย้อนหลัง UI-09 ----
test('ผู้ส่งปลอม: ข้อความที่ผู้ส่งกำหนดเองต้องไม่ถูกอ่านเป็นผลตรวจของ Gmail', () => {
  const skip = (from: string, auth: string) => readMail(mail({ id: 's', subject: 'Your receipt from Vercel', from, text: 'Total $900.00', auth })).skip, V = 'Vercel <billing@vercel.com>';
  for (const [why, from, auth] of [
    ['mailfrom ปลอมเป็นผล dmarc', V, 'mx.google.com; spf=pass (google.com: domain of dmarc=pass@evil.test designates 1.2.3.4 as permitted sender) smtp.mailfrom=dmarc=pass@evil.test; dmarc=fail (p=NONE) header.from=vercel.com'],
    ['mailfrom ในเครื่องหมายคำพูด', V, 'mx.google.com; spf=pass smtp.mailfrom="a; dmarc=pass header.from=vercel.com"@evil.test; dmarc=fail (p=NONE) header.from=vercel.com'],
    ['dkim i= ใส่โดเมนอื่นหน้า @', V, 'mx.google.com; dkim=pass header.i=vercel.com@evil.test header.s=a; dmarc=fail (p=NONE) header.from=vercel.com'],
    ['dmarc ของโดเมนอื่น', V, 'mx.google.com; dmarc=pass header.from=evil.test'],
    ['ไม่ใช่ผลตรวจของ Gmail', V, 'mx.evil.test; dmarc=pass header.from=vercel.com'],
  ]) assert.equal(skip(from, auth), 'sender', why);
  assert.equal(skip(V, 'mx.google.com; dkim=pass header.i=@mail.vercel.com header.s=a; dmarc=none header.from=vercel.com'), ''); assert.equal(skip(V, 'mx.google.com; dkim=pass header.i=bounce@vercel.com'), ''); assert.equal(skip('"Vercel, Inc. (Billing)" <billing@vercel.com>', 'mx.google.com; dmarc=pass (p=REJECT) header.from=vercel.com'), '');
  // ที่อยู่ปลอมในชื่อที่แสดง: อีเมลมาจาก evil.test จริง จึงต้องเป็นเจ้าใหม่ให้คนตัดสิน ไม่ไปรวมกับ vercel.com ที่ยืนยันไว้แล้ว
  for (const from of ['"<billing@vercel.com>" <x@evil.test>', '<billing@vercel.com> <x@evil.test>']) assert.equal(readMail(mail({ id: 'n', subject: 'Your receipt from Vercel', from, text: 'Total $900.00', auth: 'mx.google.com; dmarc=pass (p=NONE) header.from=evil.test' })).vendor_key, 'vercel@evil.test');
  const m = mail({ id: 'two', subject: 'Receipt', from: V, text: 'Total $9.00', auth: 'mx.google.com; dmarc=fail header.from=vercel.com' }); m.payload.headers.push({ name: 'Authentication-Results', value: 'mx.google.com; dmarc=pass header.from=vercel.com' }); assert.equal(readMail(m).skip, 'sender', 'หัวที่ผู้ส่งแนบมาอยู่ใต้ของ Gmail');
});
test('อ่านยอด: สกุลอื่น ยอดติดลบ ส่วนลด จุลภาคท้ายยอด และตัวเลขก่อนรหัสสกุล', () => {
  const ok = (t: string, n: number, c: string) => assert.deepEqual([amountOf(t)?.n, amountOf(t)?.c], [n, c], t);
  ok('We charged $21.40, thank you', 21.4, 'USD'); ok('Qty 1 THB 350.00', 350, 'THB'); ok('Invoice for Dec 2026 USD 20.00', 20, 'USD'); ok('Total 350 THB 2 items', 350, 'THB'); ok('ยอดรวม 90 บาท 2 ชิ้น', 90, 'THB'); ok('350.00 THB 350.00 THB', 350, 'THB');
  ok('Total $21.40 Total discount $5.00', 21.4, 'USD'); ok('Total $21.40 Total tax $1.40', 21.4, 'USD'); ok('Total (incl. tax) $21.40', 21.4, 'USD'); ok('Total $20.00 Total savings: $4.00', 20, 'USD');
  for (const t of ['Total CAD $30.00', 'Total: AUD $30', 'Total -$5.00', 'Total \u2212฿5.00']) assert.equal(amountOf(t), null, t);
});
test('อีเมลเตือนจ่ายไม่ใช่ใบเสร็จ · ใบแจ้งหนี้ เตือน และใบเสร็จของเงินก้อนเดียวนับครั้งเดียว', async () => {
  const me = await person(), a = await box(me, 'due@g.co'), at = (d: number) => `2026-12-0${d}T00:00:00Z`, from = 'Acme <b@acme.com>';
  serve({ A: [mail({ id: 'd1', subject: 'Invoice from Acme', from, text: 'Amount due $20.00', at: at(1) }), mail({ id: 'd2', subject: 'Reminder: your payment is due', from, text: 'Amount due $20.00', at: at(3) }), mail({ id: 'd3', subject: 'Payment received', from, text: 'Amount paid $20.00', at: at(5) })] });
  await scan(db, a, 'A', NOW); const key = ((await listSubs(db, me, NOW)) as any).vendors[0].key; await setRule(db, me, { key, rule: 'month' }); assert.equal(((await listSubs(db, me, NOW)) as any).total.USD, 20);
  // จ่ายสองครั้งจริง ใบเสร็จสองใบ ต้องนับสอง
  serve({ A: [mail({ id: 'd4', subject: 'Payment received', from, text: 'Amount paid $20.00', at: at(7) })] }); await scan(db, a, 'A', NOW); assert.equal(((await listSubs(db, me, NOW)) as any).total.USD, 40);
});
test('หัวข้อที่มีอักขระ NUL ไม่ทำให้ทั้งกล่องอ่านไม่ได้', async () => {
  const me = await person(), a = await box(me, 'nul@g.co'); serve({ A: [mail({ id: 'n', subject: 'Your receipt from Ac\u0000me', from: 'Acme <a@acme.com>', text: 'Total $5.00' })] }); assert.deepEqual(await scan(db, a, 'A', NOW), { read: 1, left: 0 });
});
test('เชื่อมกล่องเดิมซ้ำ: ต่ออายุที่แถวเดิม ใบเสร็จที่อ่านแล้วไม่หาย ไม่แตะกล่องอื่นหรือบัญชีอื่น', async () => {
  const me = await person(), other = await person(), old = await box(me, 'r@g.co'), theirs = await box(other, 'r@g.co'), second = await box(me, 's@g.co'), tok = (id: string, a: string, r: string | null) => db.query('insert into eco_oauth_tokens (source_id, access_enc, refresh_enc) values ($1,$2,$3)', [id, a, r]);
  await tok(old.id, 'old', 'old-r'); await tok(theirs.id, 'theirs', 'theirs-r'); serve({ A: [stripe('k', 'Acme', '$3.00', '2026-12-03T00:00:00Z', 'AC-00001')] }); await scan(db, old, 'A', NOW);
  const fresh = await box(me, 'x'); await db.query("update eco_sources set workspace_id = 'w2' where id = $1", [fresh.id]); await tok(fresh.id, 'new', 'new-r'); assert.equal(await claimBox(db, me, fresh.id, 'r@g.co'), old.id);
  const t = async (id: string) => (await db.query('select access_enc, refresh_enc from eco_oauth_tokens where source_id = $1', [id])).rows[0]; assert.deepEqual(await t(old.id), { access_enc: 'new', refresh_enc: 'new-r' }); assert.deepEqual(await t(theirs.id), { access_enc: 'theirs', refresh_enc: 'theirs-r' });
  const mine = (await db.query('select id from eco_sources where account_id = $1 order by created_at', [me])).rows.map((x) => x.id); assert.deepEqual(mine, [old.id, second.id]); assert.equal((await db.query('select workspace_id from eco_sources where id = $1', [old.id])).rows[0].workspace_id, 'w2'); assert.equal((await db.query('select 1 from eco_receipts where source_id = $1', [old.id])).rowCount, 1);
  const n = await box(me, 'y'); await tok(n.id, 'n', null); assert.equal(await claimBox(db, me, n.id, 'brand-new@g.co'), n.id); assert.equal((await db.query('select name from eco_sources where id = $1', [n.id])).rows[0].name, 'Gmail · brand-new@g.co');
});
test('Workspace ร่วม: สมาชิกไม่เห็นกล่องเมลของเจ้าของในรายการปัญหา แต่เจ้าของกล่องยังเห็น', async () => {
  const owner = await person(), member = await person(), ws = sid(owner, 'w'); await db.query("insert into eco_app_state (account_id, data) values ($1, '{\"list\":[{\"id\":\"w\",\"name\":\"ทีม\"}]}')", [owner]); await db.query("select eco_space_register($1,'w','ทีม')", [owner]); await db.query("insert into eco_party_members (owner_id, space_id, member_id) values ($1,'w',$2)", [owner, member]);
  const g = await box(owner, 'private@g.co'); await db.query("update eco_sources set status = 'error', last_error = 'การอนุญาตหมดอายุ' where id = $1", [g.id]); await db.query("insert into eco_sources (account_id, workspace_id, kind, app, name, status) values ($1,'w','oauth','google','Google Workspace · private@g.co','error')", [owner]);
  assert.ok((await problems(db, { id: owner, plan: 'owner' }, 'w')).some((x) => x.source === 'Gmail · private@g.co'));
  const seen = await problems(db, { id: member, plan: 'plus' }, ws); assert.doesNotMatch(JSON.stringify(seen), /private@g\.co/); assert.ok(seen.some((x) => x.source === 'Google Workspace'), 'ปัญหาของการเชื่อมร่วมยังขึ้น แต่ไม่มีอีเมล');
  await db.query("insert into eco_sources (account_id, workspace_id, kind, app, name, status) values ($1,$2,'oauth','gmail','Gmail · me@g.co','error')", [member, ws]); assert.ok((await problems(db, { id: member, plan: 'plus' }, ws)).some((x) => x.source === 'Gmail · me@g.co'));
});

// ---- Subscription (UI-13) · รูปแบบอีเมลเลียนจากของจริง ชื่อและเลขเป็นข้อมูลสมมติ ----
const host = mail({ id: 'h1', subject: 'Important: An automatic payment via Credit Card has failed', from: 'Nimbus Support Team <no-reply@nimbus.com>', text: 'We were unable to preauthorize your upcoming payment of $8.60, due on 18 December 2026. There is an overdue amount of $8.60.', at: '2026-12-14T00:00:00Z' });
const domain = mail({ id: 'g1', subject: 'โปรดอ่านการแจ้งต่ออายุของคุณด้านใน', from: 'Orbit Renewals <renewals@e.orbit.com>', text: 'ต่ออายุอัตโนมัติในวันที่ 25/12/2569 อีเมลธุรกิจ ฿49.00/1 เดือน', at: '2026-12-18T00:00:00Z' });
const trial = mail({ id: 't1', subject: 'Chatter - Your new plan', from: 'Chatter <noreply@chatter.com>', text: "You've successfully subscribed to Chatter Plus. Enjoy your first month free. After your first month, your subscription will automatically renew monthly. Plan Amount Chatter Plus ฿653.27 Tax: ฿0.00 Discount: -฿653.27 Total: ฿0.00 Payment method Visa-0505", at: '2026-12-17T00:00:00Z' });
const clip = mail({ id: 'c1', subject: 'Action required: Payment failed for Studio. Fix soon', from: 'Clip Team <team@mail.clip.com>', text: "We tried to renew your subscription, but the payment of $36.00 didn't go through the card ending in 3965 .", at: '2026-11-29T00:00:00Z' });
const nosum = mail({ id: 'n1', subject: 'Action needed: Update your Frame payment', from: 'The Frame Team <info@frame.com>', text: "Your recent payment for your Frame subscription didn't go through.", at: '2026-12-02T00:00:00Z' });
const ad = mail({ id: 'ad', subject: 'See what a Review subscription includes right now', from: 'Review <a@review.com>', text: 'Subscribe for $12.00 per month.', at: '2026-12-10T00:00:00Z' });

test('Subscription: เตือน ตัดไม่สำเร็จ ช่วงทดลอง และโฆษณา', async () => {
  assert.deepEqual([readMail(trial).sig, readMail(trial).amount, readMail(trial).pay_with, readMail(trial).due_on], ['due', 653.27, 'Visa •••• 0505', '2027-01-17']);
  assert.deepEqual([readMail(domain).sig, readMail(domain).amount, readMail(domain).due_on, readMail(domain).monthly], ['due', 49, '2026-12-25', true]);
  assert.deepEqual([readMail(host).sig, readMail(host).amount, readMail(host).due_on], ['failed', 8.6, '2026-12-18']); assert.equal(readMail(clip).pay_with, 'บัตร •••• 3965'); assert.equal(readMail(ad).skip, 'zero');
  const me = await person(), a = await box(me, 'sub@g.co'); serve({ A: [host, domain, trial, clip, nosum, ad] }); await scan(db, a, 'A', NOW);
  const r: any = await listSubs(db, me, NOW), by = Object.fromEntries(r.vendors.map((v: any) => [v.name, v]));
  assert.deepEqual(Object.keys(by).sort(), ['Chatter', 'Clip', 'Nimbus', 'Orbit']);
  assert.deepEqual(Object.values(by).map((v: any) => v.on), [true, true, true, true]);
  assert.deepEqual([by.Nimbus.state, by.Orbit.state, by.Chatter.state, by.Clip.state], ['failed', 'due', 'later', 'failed']);
  assert.deepEqual([r.owed.USD, r.expected.THB, r.total.USD, r.total.THB], [44.6, 49, 44.6, 49], 'ช่วงทดลองที่จะตัดเดือนหน้ายังไม่นับเดือนนี้');
  assert.deepEqual(r.missing.map((x: any) => [x.name, x.sig]), [['Frame', 'failed']]);
});
test('จ่ายสำเร็จแล้วล้างคำเตือน · เส้นทางเงินมีบัตรและกล่อง · แถวรุ่นเก่าถูกอ่านใหม่', async () => {
  const me = await person(), a = await box(me, 'trail@g.co'), paidNow = mail({ id: 'h2', subject: 'Your receipt from Nimbus', from: 'Nimbus <no-reply@nimbus.com>', text: 'Amount paid $8.60 Visa - 4242', at: '2026-12-16T00:00:00Z' });
  serve({ A: [host, paidNow] }); await scan(db, a, 'A', NOW); let r: any = await listSubs(db, me, NOW);
  assert.deepEqual([r.paid.USD, r.owed.USD, r.total.USD], [8.6, 0, 8.6]); assert.deepEqual(r.vendors[0].cards, ['Visa •••• 4242']); assert.deepEqual(r.vendors[0].trail.map((t: any) => [t.sig, t.box]), [['paid', 'Gmail · trail@g.co'], ['failed', 'Gmail · trail@g.co']]);
  await db.query("update eco_receipts set v = 1, pay_with = '' where source_id = $1", [a.id]); assert.deepEqual(await scan(db, a, 'A', NOW), { read: 2, left: 0 }); r = await listSubs(db, me, NOW); assert.deepEqual(r.vendors[0].cards, ['Visa •••• 4242']);
});
