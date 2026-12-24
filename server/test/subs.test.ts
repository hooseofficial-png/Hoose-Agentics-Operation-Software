import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { listSubs, thisMonth } from '../src/subs.ts';

const base = process.env.TEST_DATABASE_URL ?? '', name = 'subs_test_' + process.pid; let root: pg.Pool, db: pg.Pool;
const person = async () => { const id = randomUUID(); await db.query("insert into eco_accounts (id, plan, credits_left) values ($1,'free',0)", [id]); return id; };

before(async () => {
  assert.match(base, /localhost|127\.0\.0\.1/, 'ทดสอบกับฐานข้อมูลในเครื่องเท่านั้น'); root = new pg.Pool({ connectionString: base }); await root.query('create database ' + name);
  const u = new URL(base); u.pathname = '/' + name; db = new pg.Pool({ connectionString: u.toString() });
  for (const f of ['001_ai_credits', '003_app', '004_sources', '005_oauth', '019_subscriptions', '019_subscriptions', '020_receipts', '020_receipts', '023_receipt_signals']) await db.query(readFileSync(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'));
});
after(async () => { await db.end(); await root.query('drop database ' + name); await root.end(); });

test('schema: เปิด RLS', async () => { assert.equal((await db.query("select relrowsecurity from pg_class where relname = 'eco_subscriptions'")).rows[0].relrowsecurity, true); });

test('รายการที่เคยจดเองไม่ถูกนับและไม่ถูกลบ · ไม่มีใบเสร็จ = ยอด 0', async () => {
  const me = await person(); await db.query("insert into eco_subscriptions (account_id, name, amount, currency, period) values ($1, 'x', 20, 'USD', 'month')", [me]);
  const r = await listSubs(db, me); assert.deepEqual(r.total, { THB: 0, USD: 0 }); assert.equal('items' in r, false); assert.equal(r.month, thisMonth());
  assert.equal((await db.query('select 1 from eco_subscriptions where account_id = $1', [me])).rowCount, 1);
});
