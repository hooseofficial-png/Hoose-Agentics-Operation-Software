import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { migrate, steps } from '../scripts/migrate.ts';

const base = process.env.TEST_DATABASE_URL ?? '', names: string[] = []; let root: pg.Pool;
const url = (n: string) => { const u = new URL(base); u.pathname = '/' + n; return u.toString(); };
const fresh = async (k: string) => { const n = `migrate_test_${process.pid}_${k}`; await root.query('create database ' + n); names.push(n); return n; };
const use = async <T>(n: string, f: (c: pg.Client) => Promise<T>) => { const c = new pg.Client({ connectionString: url(n) }); await c.connect(); try { return await f(c); } finally { await c.end(); } };
before(() => { assert.match(base, /localhost|127\.0\.0\.1/, 'ฐานในเครื่องเท่านั้น'); root = new pg.Pool({ connectionString: base }); });
after(async () => { for (const n of names) await root.query('drop database if exists ' + n); await root.end(); });

test('ฐานว่าง: ลงครบทุกไฟล์ตามลำดับ รันซ้ำไม่ทำอะไร สองเครื่องพร้อมกันลงครั้งเดียว และทุกตารางเปิด RLS', async () => {
  const n = await fresh('a'), all = steps(), want = all.map((s) => s.name);
  await use(n, async (c) => { const r = await migrate(c, all, { check: true }); assert.deepEqual(r.left, want); assert.equal((await c.query("select count(*)::int n from pg_tables where schemaname = 'public'")).rows[0].n, 0, '--check ไม่แก้ฐาน'); });
  const [x, y] = await Promise.all([use(n, (c) => migrate(c, all, { preview: true })), use(n, (c) => migrate(c, all, { preview: true }))]);
  assert.deepEqual([...x.done, ...y.done], want); assert.ok(!x.done.length || !y.done.length);
  await use(n, async (c) => {
    assert.deepEqual(await migrate(c, all), { done: [], left: [], changed: [] });
    assert.deepEqual((await c.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity")).rows, []);
    for (const s of all) await c.query(s.sql); // กติกา: ทุกไฟล์รันซ้ำบนฐานที่ลงครบแล้วได้
  });
});
test('ฐานที่เคยลงด้วยมือ: ไม่เดาเอง จดด้วย baseline โดยไม่รันซ้ำ แล้วลงเฉพาะไฟล์ใหม่', async () => {
  const n = await fresh('b'), all = steps(), extra = { name: '900_new.sql', sql: 'create table eco_new (id int primary key)', sum: 'n' };
  await use(n, async (c) => {
    await assert.rejects(migrate(c, all, { baseline: '001' }), /ยังว่าง/);
    for (const s of all) await c.query(s.sql);
    await assert.rejects(migrate(c, all), /--baseline/); await assert.rejects(migrate(c, all, { baseline: '899' }), /ไม่มี migration/);
    const boom = all.map((s) => ({ ...s, sql: 'select 1/0' }));
    assert.equal((await migrate(c, boom, { baseline: all.at(-1)!.name.slice(0, 3) })).done.length, all.length);
    await assert.rejects(migrate(c, all, { baseline: '001' }), /ซ้ำไม่ได้/);
    await assert.rejects(migrate(c, [...all, extra], { preview: true }), /production/); // ฐานที่ผ่าน baseline ห้ามลงจาก Preview
    assert.deepEqual((await migrate(c, [...all, extra])).done, ['900_new.sql']);
  });
});
test('ไฟล์ที่ล้มเหลวย้อนกลับทั้งไฟล์ และไฟล์ที่ลงแล้วห้ามแก้', async () => {
  const n = await fresh('c'), a = { name: '001_a.sql', sql: 'create table t_a (id int)', sum: 'a' }, b = { name: '002_b.sql', sql: 'create table t_b (id int); select 1/0', sum: 'b' };
  await use(n, async (c) => {
    await assert.rejects(migrate(c, [a, b]), /002_b\.sql/); assert.equal((await c.query("select to_regclass('t_a') a, to_regclass('t_b') b")).rows[0].b, null);
    assert.deepEqual((await migrate(c, [a, b], { check: true })).left, ['002_b.sql']);
    await assert.rejects(migrate(c, [{ ...a, sum: 'x' }]), /ถูกแก้/); assert.deepEqual((await migrate(c, [{ ...a, sum: 'x' }], { check: true })).changed, ['001_a.sql']);
  });
});
