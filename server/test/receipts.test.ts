import test, { before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { amountOf, readMail, plain, scan, setRule, monthStart, nameKey } from '../src/receipts.ts';
import { listSubs, saveSub } from '../src/subs.ts';

// Gmail จำลองมีเฉพาะในเทสต์ · ฐานเป็น Postgres จริง
const base = process.env.TEST_DATABASE_URL ?? '', name = 'receipts_test_' + process.pid, NOW = new Date('2026-12-20T05:00:00Z'), real = globalThis.fetch; let root: pg.Pool, db: pg.Pool;
const b64 = (s: string) => Buffer.from(s).toString('base64url');
type M = { id: string; subject: string; from: string; text?: string; html?: string; at?: string; auth?: string; mid?: string };
const mail = (m: M) => ({ id: m.id, internalDate: String(+new Date(m.at ?? '2026-12-03T03:00:00Z')), payload: { mimeType: 'multipart/alternative', headers: [{ name: 'Subject', value: m.subject }, { name: 'From', value: m.from }, { name: 'Message-ID', value: m.mid ?? '<' + m.id + '@x>' }, { name: 'Authentication-Results', value: m.auth ?? 'mx.google.com; dkim=pass header.i=@x.com; dmarc=pass (p=REJECT)' }], parts: [...(m.text ? [{ mimeType: 'text/plain', body: { data: b64(m.text) } }] : []), ...(m.html ? [{ mimeType: 'text/html', body: { data: b64(m.html) } }] : [])] } });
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
  for (const f of ['001_ai_credits', '003_app', '004_sources', '005_oauth', '019_subscriptions', '020_receipts', '020_receipts']) await db.query(readFileSync(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'));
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

test('หลายกล่อง: นับเมื่อคนยืนยัน ตัดฉบับซ้ำ รอบิลจากเดือนก่อน และไม่อ่านซ้ำ', async () => {
  const me = await person(), a = await box(me, 'a@g.co'), b = await box(me, 'b@g.co'), log: string[] = [];
  const inv = mail({ id: 'i1', subject: 'Invoice from Vercel Inc. #INV-0099', from: 'Vercel <billing@vercel.com>', text: 'Amount due $20.00', at: '2026-12-02T00:00:00Z' });
  serve({ A: [stripe('v12', 'Vercel Inc.', '$20.00', '2026-12-03T00:00:00Z', '2045-0012'), inv, stripe('v11', 'Vercel Inc.', '$18.00', '2026-11-03T00:00:00Z', '2045-0011'), stripe('n11', 'Neon LLC', '$19.00', '2026-11-25T00:00:00Z', '7777-0001'), mail({ id: 'shop', subject: 'ใบเสร็จ', from: 'ร้านกาแฟ <a@cafe.test>', text: 'ยอดรวม 90 บาท' })], B: [stripe('fw', 'Vercel Inc.', '$20.00', '2026-12-03T00:00:00Z', '2045-0012', '<v12@x>'), stripe('v2', 'Vercel Inc.', '$20.00', '2026-12-05T00:00:00Z', '2045-0500')] }, log);
  assert.deepEqual(await scan(db, a, 'A', NOW), { read: 5, left: 0 }); await scan(db, b, 'B', NOW);
  let r: any = await listSubs(db, me, NOW); assert.deepEqual(r.total, { THB: 0, USD: 0 }, 'ยังไม่ยืนยัน ห้ามนับ'); assert.equal(r.boxes.length, 2);
  await setRule(db, me, { key: 'vercel@stripe.com', rule: 'month' }); await setRule(db, me, { key: 'neon@stripe.com', rule: 'month' }); const cafe = r.vendors.find((x: any) => x.name === 'ร้านกาแฟ').key; await setRule(db, me, { key: cafe, rule: 'no' });
  r = await listSubs(db, me, NOW); assert.deepEqual([r.paid.USD, r.expected.USD, r.total.USD, r.total.THB], [40, 19, 59, 0]); assert.equal(r.vendors.length, 3, 'ใบแจ้งหนี้ถูกรวมกับใบเสร็จ');
  await setRule(db, me, { key: 'neon@stripe.com', rule: 'once' }); assert.equal(((await listSubs(db, me, NOW)) as any).total.USD, 40);
  const n = log.length; assert.deepEqual(await scan(db, a, 'A', NOW), { read: 0, left: 0 }); assert.equal(log.length, n + 1);
  // จดเองชื่อเดียวกันไม่นับซ้ำ
  await saveSub(db, me, { name: 'vercel', amount: 20, currency: 'USD', period: 'month' }); r = await listSubs(db, me, NOW); assert.equal(r.total.USD, 40); assert.equal(r.items[0].by_mail, true);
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
