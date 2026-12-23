import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { listSubs, saveSub, dropSub, thisMonth } from '../src/subs.ts';

const base = process.env.TEST_DATABASE_URL ?? '', name = 'subs_test_' + process.pid; let root: pg.Pool, db: pg.Pool;
const person = async () => { const id = randomUUID(); await db.query("insert into eco_accounts (id, plan, credits_left) values ($1,'free',0)", [id]); return id; };
const bad = (status: number) => (e: any) => e.status === status;
const one = { name: 'Vercel', amount: 20, currency: 'USD', period: 'month' };

before(async () => {
  assert.match(base, /localhost|127\.0\.0\.1/, 'ทดสอบกับฐานข้อมูลในเครื่องเท่านั้น'); root = new pg.Pool({ connectionString: base }); await root.query('create database ' + name);
  const u = new URL(base); u.pathname = '/' + name; db = new pg.Pool({ connectionString: u.toString() });
  for (const f of ['001_ai_credits', '003_app', '004_sources', '005_oauth', '019_subscriptions', '019_subscriptions', '020_receipts', '020_receipts']) await db.query(readFileSync(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'));
});
after(async () => { await db.end(); await root.query('drop database ' + name); await root.end(); });

test('schema: เปิด RLS', async () => { assert.equal((await db.query("select relrowsecurity from pg_class where relname = 'eco_subscriptions'")).rows[0].relrowsecurity, true); });

test('ยอดเดือนนี้: รายเดือนทุกรายการ รายปีเฉพาะเดือนที่เรียกเก็บ แยกสกุลเงิน', async () => {
  const me = await person(), m = thisMonth(), other = (m % 12) + 1;
  await saveSub(db, me, one); await saveSub(db, me, { ...one, name: 'Neon', amount: '0.1' }); await saveSub(db, me, { ...one, name: 'โดเมน', amount: 500, currency: 'THB', period: 'year', due_month: m });
  const r = await saveSub(db, me, { ...one, name: 'ปีหน้า', amount: 999, period: 'year', due_month: other });
  assert.deepEqual(r.total, { THB: 500, USD: 20.1 }); assert.equal(r.items.length, 4); assert.equal(r.items[3].due, false);
});

test('บัญชีอื่นมองไม่เห็น แก้ไม่ได้ ลบไม่ได้', async () => {
  const a = await person(), b = await person(), id = (await saveSub(db, a, one)).items[0].id;
  assert.equal((await listSubs(db, b)).items.length, 0);
  await assert.rejects(saveSub(db, b, { ...one, id, amount: 1 }), bad(404)); await assert.rejects(dropSub(db, b, id), bad(404));
  assert.equal((await saveSub(db, a, { ...one, id, amount: 25 })).total.USD, 25);
  assert.equal((await dropSub(db, a, id)).items.length, 0);
});

test('ข้อมูลผิดตอบ 400 และเกิน 100 รายการตอบ 409', async () => {
  const me = await person();
  for (const x of [{ name: ' ' }, { amount: 0 }, { amount: 'abc' }, { currency: 'EUR' }, { period: 'week' }, { period: 'year' }, { url: 'http://x.com' }, { url: 'javascript:alert(1)' }]) await assert.rejects(saveSub(db, me, { ...one, ...x }), bad(400));
  await assert.rejects(dropSub(db, me, 'ไม่ใช่รหัส'), bad(404));
  await db.query("insert into eco_subscriptions (account_id, name, amount, currency, period) select $1, 'x', 1, 'THB', 'month' from generate_series(1, 100)", [me]);
  await assert.rejects(saveSub(db, me, one), bad(409));
});

test('เพิ่มพร้อมกันตอนมี 99 รายการ: สำเร็จหนึ่ง อีกอันได้ 409', async () => {
  const me = await person(); await db.query("insert into eco_subscriptions (account_id, name, amount, currency, period) select $1, 'x', 1, 'THB', 'month' from generate_series(1, 99)", [me]);
  const r = await Promise.allSettled([saveSub(db, me, one), saveSub(db, me, one)]); assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1); assert.equal((r.find((x) => x.status === 'rejected') as any).reason.status, 409);
  assert.equal((await db.query('select count(*)::int n from eco_subscriptions where account_id = $1', [me])).rows[0].n, 100);
});
