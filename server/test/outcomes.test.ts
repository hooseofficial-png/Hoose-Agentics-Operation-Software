// ประวัติผลงานถาวร (017) กับ Postgres จริง
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { assetOf, keep, rounds, round, drop, recall, claim, unclaim, slotOf, type Asset } from '../src/outcomes.ts';
import { spaceOf } from '../src/space.ts';
import { newSpace, joinSpace, saveState } from '../src/state.ts';
import { patch, whoIs } from '../../lib/outcome.ts';
const base = process.env.TEST_DATABASE_URL ?? '', name = 'outcomes_test_' + process.pid; let root: pg.Pool, db: pg.Pool;
const sql = (f: string) => readFileSync(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'), one = async (q: string, p: any[] = []) => (await db.query(q, p)).rows[0], bad = (s: number, c?: string) => (e: any) => e.status === s && (!c || e.code === c);
const person = async (space = 'w1') => { const id = randomUUID(); await db.query("insert into eco_accounts (id, plan, credits_left) values ($1,'plus',100)", [id]); await db.query("insert into eco_users (id, email, name, pass_hash) values ($1,$2,'ทดสอบ','x')", [id, id + '@t.co']); await newSpace(db, id, space, 'ร้านกาแฟ', 'ทีม'); return id; };
const asset = (id: string, x: Partial<Asset> = {}): Asset => ({ id, kind: 'deck', name: 'Pitch', why: '', parts: [{ key: 'planner', name: 'นักวางแผน' }], ...x });
const deck = (...t: string[]) => ({ name: 'ชื่อจาก Claude', client: '', sections: t.map((title) => ({ title, points: ['จุด ' + title], who: 'planner', ref: 1 })), missing: ['งบ'] });
const put = async (me: string, a: Asset, data: any, x: { action?: string; request?: string; work?: unknown; ws?: string } = {}) => keep(db, { at: await spaceOf(db, me, x.ws ?? 'w1'), me, request: x.request ?? me + ':' + randomUUID(), action: x.action ?? 'deliver', asset: a, data, work: x.work });
const save = async (me: string, data: any, id = 'w1') => { const v = (await one("select coalesce((vers->>$2)::int, 1) v from eco_app_state where account_id = $1", [me, id])).v, s = await one('select ver from eco_shared_space where owner_id = $1 and space_id = $2', [me, id]); const r = await saveState(db, me, { spaces: { [id]: { base: s?.ver ?? v, data } } }); assert.deepEqual(r.conflicts, []); };
let old: { me: string; key: string; request: string };
before(async () => {
  assert.match(base, /localhost|127\.0\.0\.1/, 'ฐานในเครื่องเท่านั้น'); root = new pg.Pool({ connectionString: base }); await root.query('create database ' + name); const u = new URL(base); u.pathname = '/' + name; db = new pg.Pool({ connectionString: u.toString(), max: 12 });
  for (const f of ['001_ai_credits', '003_app', '004_sources', '005_oauth', '006_party', '007_ai_result', '008_quasar', '009_quasar_link', '010_files_guard', '011_auth', '014_workspace_map', '012_office', '015_office_jobs', '016_outcomes', '021_members']) await db.query(sql(f));
  // ผลงาน Office ที่เก็บไว้ก่อนมี 017
  const me = await person(), key = 'ro1-r-mkt-1', request = me + ':' + key, w = (await one("select workspace_id w from eco_space_map where owner_id = $1 and space_id = 'w1'", [me])).w; old = { me, key, request };
  await db.query("insert into eco_office_jobs (workspace_id, job_key, slot, kind, request_id, account_id) values ($1,$2,'s','run',$3,$4)", [w, key, request, me]);
  const o = await one("insert into eco_outcomes (workspace_id, kind, name, created_by, request_id) values ($1,'template','จาก Office',$2,$3) returning id", [w, me, request]);
  await db.query("insert into eco_outcome_rounds (outcome_id, round, why, body) values ($1,1,'รอบแรก',$2)", [o.id, JSON.stringify(deck('ของ Office'))]);
  for (const f of ['017_sandbox_outcomes', '017_sandbox_outcomes', '018_asset_jobs', '018_asset_jobs']) await db.query(sql(f));
});
after(async () => { await db.end(); await root.query('drop database ' + name); await root.end(); });

test('017: ผลงาน Office ที่มีอยู่แล้วผูกกับชิ้นใน Library และรันซ้ำได้', async () => {
  const l = await rounds(db, old.me, 'w1', 'of-' + old.key); assert.equal(l.length, 1); assert.equal(l[0].by, 'ทดสอบ'); assert.equal((await recall(db, old.request))?.sections[0].title, 'ของ Office');
  assert.equal(await put(old.me, asset('of-' + old.key, { kind: 'template', why: 'แก้' }), { changes: [{ do: 'add', at: 1, section: { title: 'เพิ่ม', points: [] } }] }, { action: 'fix', work: { sections: [{ title: 'ของ Office', points: ['x'], who: 'ฝ่าย' }] } }), 2);
});
test('คำขอเดิมเก็บรอบเดียว แม้ส่งพร้อมกัน · สร้างใหม่ทับชิ้นเดิมได้รอบถัดไป รอบเก่ายังเปิดได้', async () => {
  const me = await person(), a = asset('a1'), request = me + ':same';
  assert.deepEqual(await Promise.all([1, 2, 3, 4].map(() => put(me, a, deck('หนึ่ง'), { request }))), [1, 1, 1, 1]); assert.equal(await put(me, asset('a1', { why: 'ทำใหม่ ' }), deck('สอง')), 2);
  const l = await rounds(db, me, 'w1', 'a1'); assert.deepEqual(l.map((r) => r.round), [2, 1]); const r1 = await round(db, me, 'w1', 'a1', '1'); assert.equal(r1.body.sections[0].title, 'หนึ่ง'); assert.equal(r1.body.sections[0].who, 'นักวางแผน'); assert.equal(r1.body.name, 'Pitch');
  assert.equal((await one("select current_round c from eco_outcomes where asset_id = 'a1'")).c, 2); await assert.rejects(round(db, me, 'w1', 'a1', 3), bad(404)); await assert.rejects(round(db, me, 'w1', 'a1', 'x'), bad(400, 'round'));
});
test('แก้ผลงานที่มีก่อน 017: เก็บของเดิมเป็นรอบแรก แล้วรอบที่แก้ตามรายการของ Claude', async () => {
  const me = await person(), work = { name: 'เดิม', client: '', sections: [{ at: 1, title: 'ก', points: ['1'], who: 'คน', ref: 0 }, { at: 2, title: 'ข', points: ['2'], who: '', ref: 2 }] };
  const changes = [{ do: 'replace', at: 1, section: { title: 'ก2', points: ['ใหม่'], who: 'นักวางแผน', ref: 0 } }, { do: 'remove', at: 2 }, { do: 'add', at: 2, section: { title: 'ค', points: [], who: '', ref: 0 } }];
  assert.equal(await put(me, asset('old1', { why: 'สั้นลง' }), { changes }, { action: 'fix', work }), 2);
  const [a, b] = [await round(db, me, 'w1', 'old1', 1), await round(db, me, 'w1', 'old1', 2)]; assert.deepEqual(a.body.sections.map((s: any) => s.title), ['ก', 'ข']); assert.equal(a.why, 'ก่อนแก้ครั้งนี้'); assert.deepEqual(b.body.sections.map((s: any) => s.title), ['ก2', 'ค']); assert.equal(b.why, 'สั้นลง'); assert.equal((await rounds(db, me, 'w1', 'old1'))[1].by, '', 'รอบก่อนแก้ไม่รู้คนสั่ง');
  // BUG-006: บัญชีที่ไม่ได้ตั้งชื่อยังบอกได้ว่าใครสั่ง
  assert.deepEqual((await rounds(db, me, 'w1', 'old1')).map((r) => [r.mine, r.member]), [[true, true], [false, false]]);
});
test('สองคำขอพร้อมกันได้คนละรอบ ไม่ทับกัน', async () => {
  const me = await person(), n = await Promise.all(Array.from({ length: 8 }, (_, i) => put(me, asset('c1'), deck('ร่าง ' + i)))); assert.deepEqual([...n].sort(), [1, 2, 3, 4, 5, 6, 7, 8]); assert.equal((await rounds(db, me, 'w1', 'c1')).length, 8);
  assert.equal((await one("select count(*)::int n from eco_outcomes where asset_id = 'c1'")).n, 1);
});
test('บัญชีอื่นและ Workspace อื่นอ่านหรือลบไม่ได้ · สมาชิก Party อ่านได้', async () => {
  const me = await person('mine9'), other = await person(); await put(me, asset('p1'), deck('ลับ'), { ws: 'mine9' });
  for (const f of [() => rounds(db, other, 'mine9', 'p1'), () => round(db, other, 'mine9', 'p1', 1), () => drop(db, other, 'mine9', 'p1'), () => rounds(db, other, 'p_0123456789ab', 'p1')]) await assert.rejects(f, bad(404, 'ws_unknown'));
  assert.deepEqual(await rounds(db, other, 'w1', 'p1'), []); await assert.rejects(round(db, other, 'w1', 'p1', 1), bad(404));
  await db.query("insert into eco_party (code, owner_id, space_id, name) values ('OUT001',$1,'mine9','ร่วม')", [me]); const p = (await joinSpace(db as any, other, 'OUT001')).id;
  assert.equal((await rounds(db, other, p, 'p1')).length, 1); assert.equal((await round(db, other, p, 'p1', 1)).body.sections[0].title, 'ลับ'); assert.equal(await put(other, asset('p1'), deck('ของสมาชิก'), { ws: p }), 2); assert.equal((await rounds(db, me, 'mine9', 'p1')).length, 2);
  // Workspace ร่วม: ดูจากชุดกลาง
  await save(me, { real: 1, assets: [{ id: 'p1' }] }, 'mine9'); await assert.rejects(drop(db, other, p, 'p1'), bad(409, 'in_use'));
});
test('ลบประวัติได้เมื่อไม่อยู่ใน Library และถังขยะแล้วเท่านั้น', async () => {
  const me = await person(); await put(me, asset('d1'), deck('x'));
  await save(me, { real: 1, assets: [{ id: 'd1' }], trash: [] }); await assert.rejects(drop(db, me, 'w1', 'd1'), bad(409, 'in_use'));
  await save(me, { real: 1, assets: [], trash: [{ id: 't', type: 'asset', item: { id: 'd1' } }] }); await assert.rejects(drop(db, me, 'w1', 'd1'), bad(409, 'in_use'));
  await save(me, { real: 1, assets: [], trash: [] }); assert.deepEqual(await drop(db, me, 'w1', 'd1'), { ok: true }); await assert.rejects(drop(db, me, 'w1', 'd1'), bad(404)); assert.deepEqual(await rounds(db, me, 'w1', 'd1'), []); assert.equal((await one('select count(*)::int n from eco_outcome_rounds r where not exists (select 1 from eco_outcomes o where o.id = r.outcome_id)')).n, 0);
});
test('เปิดจากรอบที่เก็บ: รูปเดียวกับคำตอบที่หน้าจอใช้ได้', async () => {
  const me = await person(), r = () => me + ':' + randomUUID(), a = r(), b = r(), c = r();
  await put(me, asset('r1'), deck('หนึ่ง'), { request: a }); const d: any = await recall(db, a); assert.deepEqual(d.sections[0], { title: 'หนึ่ง', points: ['จุด หนึ่ง'], who: 'นักวางแผน', ref: 1 }); assert.deepEqual([d.name, d.missing], ['Pitch', ['งบ']]);
  await put(me, asset('r2', { kind: 'flow' }), { steps: [{ name: 'รับงาน', how: 'ถามก่อน' }], decide: 'ราคา' }, { action: 'think', request: b }); const f: any = await recall(db, b); assert.deepEqual(f.steps, [{ name: 'รับงาน', how: 'ถามก่อน' }]); assert.equal(f.decide, 'ราคา');
  await put(me, asset('r1'), { changes: [] }, { action: 'fix', request: c, work: { sections: [{ title: 'หนึ่ง', points: ['p'], who: 'นักวางแผน' }] } }); assert.equal(((await recall(db, c)) as any).sections.length, 1); assert.equal(await recall(db, me + ':none'), null);
  assert.equal(await put(me, asset('r3'), { sections: [] }), null, 'ไม่มีเนื้อหาไม่เก็บ'); assert.equal((await one("select count(*)::int n from eco_outcomes where asset_id = 'r3'")).n, 0);
});
test('ข้อมูลผลงานผิดรูปถูกปฏิเสธ งานที่ไม่มีผลงานได้ null และปิดบังเหตุผลที่มีข้อมูลลับ', () => {
  assert.equal(assetOf('ask', { id: 'x' }), null); assert.equal(assetOf('deliver', undefined), null); for (const v of ['x', [], { id: 'a b', kind: 'deck' }, { id: 'a', kind: 'agent' }]) assert.throws(() => assetOf('deliver', v), bad(400, 'asset'));
  assert.doesNotMatch(assetOf('fix', { id: 'a', kind: 'deck', why: 'โทร 081-234-5678' })!.why, /081-234/);
});
test('lib/outcome: แก้ตามลำดับของเดิม ค่าผิดไม่ทำให้พัง', () => {
  const to = (s: any) => s as string, run = (c: any, old = ['a', 'b', 'c']) => patch(old, c, to);
  assert.deepEqual(run([{ do: 'remove', at: 1 }, { do: 'replace', at: 3, section: 'C' }, { do: 'add', at: 2, section: 'n' }]), ['b', 'n', 'C']); assert.deepEqual(run([{ do: 'add', at: 99, section: 'z' }]), ['a', 'b', 'c', 'z']);
  assert.deepEqual(run(undefined as any), ['a', 'b', 'c']); assert.deepEqual(run([null, { do: 'replace', at: 1 }]), ['a', 'b', 'c']); assert.deepEqual(run([{ do: 'add', at: 1, section: 'x' }], []), ['x']); assert.deepEqual(run([{ do: 'remove', at: 1 }], ['a']), ['a'], 'ลบจนหมดคงของเดิม');
  const parts = [{ key: 'planner', name: 'นักวางแผน' }]; assert.deepEqual(['planner', 'นักวางแผน', 'อื่น'].map((w) => whoIs(w, parts)), ['นักวางแผน', 'นักวางแผน', '']);
});

test('018: ชิ้นเดียวกันมีงานเปิดได้งานเดียว · ไม่ได้เริ่มจริง จบแล้ว หรือค้าง จึงจองใหม่ได้', async () => {
  const a = await person('mine9'), b = await person(); await db.query("insert into eco_party (code, owner_id, space_id, name) values ('JOB001',$1,'mine9','ร่วม')", [a]); const p = (await joinSpace(db as any, b, 'JOB001')).id;
  const A = await spaceOf(db, a, 'mine9'), B = await spaceOf(db, b, p), ra = a + ':' + randomUUID(), rb = b + ':' + randomUUID();
  // กดพร้อมกัน: ได้ทำคนเดียว อีกคนได้ 409
  const got = await Promise.allSettled([claim(db, A, a, 'x1', ra), claim(db, B, b, 'x1', rb)]); assert.deepEqual(got.map((g) => g.status).sort(), ['fulfilled', 'rejected']); assert.ok(bad(409, 'busy')((got.find((g) => g.status === 'rejected') as PromiseRejectedResult).reason));
  const [win, winner, lose, loser, at] = got[0].status === 'fulfilled' ? [ra, a, rb, b, B] : [rb, b, ra, a, A];
  await claim(db, winner === a ? A : B, winner, 'x1', win);                 // คำขอเดิมส่งซ้ำ
  await claim(db, at, loser, 'x2', lose + 'x');                             // คนละชิ้นไม่ติดกัน
  await unclaim(db, win); await claim(db, at, loser, 'x1', lose);           // ไม่เคยเริ่มเรียก Claude = คืนที่จอง
  await db.query("insert into eco_ai_calls (id, account_id, action, model, credits, held_usd) values ($1,$2,'fix','m',0,0)", [lose, loser]); await db.query("update eco_asset_jobs set created_at = now() - interval '1 hour' where request_id = $1", [lose]);
  await assert.rejects(claim(db, A, a, 'x1', a + ':next-0001'), bad(409, 'busy')); await unclaim(db, lose); await assert.rejects(claim(db, A, a, 'x1', a + ':next-0001'), bad(409), 'เริ่มแล้วคืนไม่ได้');
  await db.query("update eco_ai_calls set at = now() - interval '4 minutes' where id = $1", [lose]); await claim(db, A, a, 'x1', a + ':next-0001');   // ค้าง
  await db.query("insert into eco_ai_calls (id, account_id, action, model, status, credits, held_usd) values ($1,$2,'fix','m','done',0,0)", [a + ':next-0001', a]); await claim(db, B, b, 'x1', b + ':next-0002');   // จบแล้ว
});

test('A-02: เทรนและสรุปลูกค้าชิ้นเดียวกันพร้อมกันสองคน ได้ทำคนเดียว คนที่สองไม่ถูกหัก credits', async () => {
  const a = await person('mine8'), b = await person(); await db.query("insert into eco_party (code, owner_id, space_id, name) values ('JOB002',$1,'mine8','ร่วม')", [a]); const { id: p } = await joinSpace(db, b, 'JOB002'), A = await spaceOf(db, a, 'mine8'), B = await spaceOf(db, b, p);
  await db.query('update eco_ai_settings set enabled = true');
  const left = async (id: string) => (await one('select credits_left c from eco_accounts where id = $1', [id])).c;
  // ลำดับเดียวกับ /api/ai: จองก่อน แล้วจึงให้ eco_ai_begin หัก credits
  const order = async (at: typeof A, me: string, action: string, item: string) => { const rq = me + ':' + randomUUID(); await claim(db, at, me, slotOf(action, item), rq); assert.equal((await one("select eco_ai_begin($1,$2,$3,$4,'m',0.001) s", [rq, me, at.id, action])).s, 'ok'); return rq; };
  for (const action of ['train', 'client_sum']) {
    const had = [await left(a), await left(b)], got = await Promise.allSettled([order(A, a, action, 'x1'), order(B, b, action, 'x1')]), lost = got.find((g) => g.status === 'rejected') as PromiseRejectedResult;
    assert.deepEqual(got.map((g) => g.status).sort(), ['fulfilled', 'rejected']); assert.ok(bad(409, 'busy')(lost.reason));
    const paid = [had[0] - await left(a), had[1] - await left(b)], cost = (await one('select credits c from eco_ai_actions where id = $1', [action])).c;
    assert.ok(cost > 0); assert.equal(paid[got[0].status === 'fulfilled' ? 0 : 1], cost); assert.equal(paid[got[0].status === 'fulfilled' ? 1 : 0], 0);
    // งานแรกจบแล้ว คนที่สองสั่งต่อได้
    const [won, next, at] = got[0].status === 'fulfilled' ? [got[0].value, b, B] : [(got[1] as PromiseFulfilledResult<string>).value, a, A]; await db.query('select eco_ai_end($1,true,0.001,1,1,null)', [won]); await order(at, next, action, 'x1');
  }
  assert.equal((await one("select count(*)::int n from eco_asset_jobs where workspace_id = $1", [A.id])).n, 2, 'ข้อมูลกับโฟลเดอร์ที่รหัสตรงกันจองแยกกัน');
});
test('A-02: ชื่อที่ใช้จองของแต่ละงาน และรหัสผิดรูปได้ 400', () => {
  assert.equal(slotOf('train', 'x1'), 'data:x1'); assert.equal(slotOf('client_sum', 'x1'), 'folder:x1'); assert.equal(slotOf('fix', 'x1'), 'x1'); assert.equal(slotOf('agent', 'x1'), 'x1'); assert.equal(slotOf('deliver', 'x1', asset('x1')), 'x1');
  assert.equal(slotOf('ask', 'x1'), null); assert.equal(slotOf('deliver', 'x1'), null); assert.equal(slotOf('fix', undefined), null);
  for (const a of ['train', 'client_sum']) for (const x of [undefined, null]) assert.throws(() => slotOf(a, x), bad(400, 'reload'), 'หน้ารุ่นเก่าต้องโหลดใหม่ก่อน ไม่งั้นข้ามการจอง');
  for (const x of ['a b', '', 'x'.repeat(61), 5, {}]) assert.throws(() => slotOf('train', x), bad(400, 'item'));
});
