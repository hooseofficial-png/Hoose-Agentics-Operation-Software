import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { check, link, links, unlink, runAgent } from '../src/agentlink.ts';

// ฝั่งผู้เรียกใช้ Postgres จริงที่ไม่มีตารางของแอปที่ให้บริการ Agent เลย · ปลายทางเป็น HTTP server จำลองตามสัญญา API
process.env.TOKEN_KEY = 'test-only-key-'.repeat(4);
const root0 = process.env.TEST_DATABASE_URL ?? '', name = 'link_test_' + process.pid, K = 'hoose_ag_' + 'A'.repeat(40), K2 = 'hoose_ag_' + 'B'.repeat(40); let root: pg.Pool, db: pg.Pool, srv: http.Server, base = '', mode = 'ok', seen: any[] = [];
const err = (st: number, code?: string) => (e: any) => e.status === st && (!code || e.code === code), me = async () => { const id = randomUUID(); await db.query("insert into eco_accounts (id, plan, credits_left) values ($1,'plus',100)", [id]); return id; };
before(async () => {
  assert.match(root0, /localhost|127\.0\.0\.1/); root = new pg.Pool({ connectionString: root0 }); await root.query('create database ' + name); const u = new URL(root0); u.pathname = '/' + name; db = new pg.Pool({ connectionString: u.toString() });
  for (const f of ['001_ai_credits', '003_app', '013_agent_links', '013_agent_links']) await db.query(readFileSync(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'));
  srv = http.createServer((q, r) => { let t = ''; q.on('data', (d) => (t += d)).on('end', () => { seen.push({ m: q.method, h: q.headers, b: t && JSON.parse(t) }); const j = (s: number, b: any) => r.writeHead(s, { 'content-type': 'application/json' }).end(JSON.stringify(b));
    if (mode === '500') return j(500, {}); if (mode === 'html') return r.writeHead(200).end('<html>'); if (mode === 'slow') return; if (mode === 'go') return r.writeHead(302, { location: 'http://127.0.0.1:1/' }).end(); if (![`Bearer ${K}`, `Bearer ${K2}`].includes(q.headers.authorization!) || mode === '401') return j(401, { code: 'key' }); if (mode === 'inactive') return j(403, { code: 'inactive' }); if (mode === '402') return j(402, { code: 'credits' });
    j(200, q.method === 'GET' ? { name: 'นักวิจัย', kind: 'agent', about: 'ค้นข้อมูล', can: ['สรุป', 5], ver: 3, level: 2, prompt: 'ความลับ' } : { agent: 'นักวิจัย', output: 'ผลงานจริง' }); }); });
  await new Promise<void>((f) => srv.listen(0, '127.0.0.1', f)); base = 'http://127.0.0.1:' + (srv.address() as any).port;
});
after(async () => { srv.closeAllConnections(); srv.close(); await db.end(); await root.query('drop database ' + name); await root.end(); });

test('เชื่อม: ตรวจกับ API จริง เก็บ key แบบเข้ารหัส และไม่รับข้อมูลเกินสัญญา', async () => {
  const u = await me(), l = await link(db, u, base, K); assert.deepEqual({ ...l, id: 0 }, { id: 0, name: 'นักวิจัย', kind: 'agent', role: 'ค้นข้อมูล', can: ['สรุป'], level: 2, ver: 3, active: true }); const row = JSON.stringify((await db.query('select * from eco_agent_links')).rows); assert.doesNotMatch(row, new RegExp(K)); assert.doesNotMatch(row, /ความลับ/); assert.equal(seen.at(-1).h.cookie, undefined);
  assert.equal((await link(db, u, base, K)).id, l.id); for (const k of ['', 'x', 'hoose_pk_' + 'A'.repeat(40), null]) await assert.rejects(check(base, k), err(400)); await assert.rejects(check(base, 'hoose_ag_' + 'C'.repeat(40)), err(404, 'key'));
});
test('สั่งงาน: ส่งเฉพาะคำสั่งที่ปิดข้อมูลส่วนตัว ได้เฉพาะผลลัพธ์ และคนอื่นใช้ลิงก์เราไม่ได้', async () => {
  const u = await me(), x = await me(), l = await link(db, u, base, K); assert.deepEqual(await runAgent(db, u, base, l.id, 'โทร 081-234-5678', 'ทีมขาย', 'req-0001'), { result: 'ผลงานจริง' }); assert.deepEqual(Object.keys(seen.at(-1).b), ['input']); assert.doesNotMatch(seen.at(-1).b.input, /081/); assert.equal(decodeURIComponent(seen.at(-1).h['x-hoose-app']), 'QUARK · ทีมขาย'); assert.match(String(seen.at(-1).h['idempotency-key']), /^[0-9a-f]{40}$/); assert.equal(seen.at(-1).h.cookie, undefined);
  const n = seen.length; assert.ok('off' in await runAgent(db, x, base, l.id, 'x', '', 'req-0001')); assert.ok('off' in await runAgent(db, u, base, 'nope', 'x', '', 'req-0001')); assert.equal(seen.length, n); assert.deepEqual((await links(db, x, base)).links, []); await assert.rejects(unlink(db, x, l.id), err(404)); await unlink(db, u, l.id); await assert.rejects(unlink(db, u, l.id), err(404));
});
test('ปลายทางมีปัญหา: บอกเหตุจริง เรียกครั้งเดียวไม่ลองซ้ำ และไม่ตัดสินว่า key เสียเมื่อแค่ล่ม', async () => {
  const u = await me(), l = await link(db, u, base, K2), stale = () => db.query("update eco_agent_links set checked_at = now() - interval '5 minutes'");
  for (const [m, text] of [['500', 'ปลายทางไม่พร้อม'], ['html', 'ปลายทางไม่พร้อม'], ['go', 'ปลายทางไม่พร้อม'], ['slow', 'ปลายทางไม่พร้อม'], ['401', 'key ถูกยกเลิกหรือหมดอายุ'], ['inactive', 'Agent ปิดใช้งานอยู่'], ['402', 'credits ของ Agent นี้ไม่พอ']]) { mode = m; const n = seen.length; assert.deepEqual(await runAgent(db, u, base, l.id, 'x', '', 'req-0001', 400), { off: text }, m); assert.equal(seen.length, n + 1, m); }
  mode = '500'; await stale(); let g: any = (await links(db, u, base)).links[0]; assert.deepEqual([g.live, g.down, g.name], [true, true, 'นักวิจัย']); await assert.rejects(check(base, K), err(502, 'down')); mode = '401'; await stale(); g = (await links(db, u, base)).links[0]; assert.deepEqual([g.live, g.down], [false, false]); mode = 'inactive'; g = (await links(db, u, base)).links[0]; assert.deepEqual([g.live, g.active], [true, false]); mode = 'ok';
  assert.deepEqual(await runAgent(db, u, 'http://127.0.0.1:1', l.id, 'x', '', 'req-0001'), { off: 'ปลายทางไม่พร้อม' });
});
