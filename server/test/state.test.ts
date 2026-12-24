import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { loadState, saveState, saveOld, changes, newSpace, joinSpace } from '../src/state.ts';
import { spaceOf, spaceOr, sid } from '../src/space.ts';
import { putFile, forAi } from '../src/files.ts';
import { merge, sums, dirty, same } from '../../lib/merge.ts';

process.env.TOKEN_KEY = 'test-only-key-'.repeat(4);
const base = process.env.TEST_DATABASE_URL ?? '', name = 'state_test_' + process.pid; let root: pg.Pool, db: pg.Pool; const sql = (f: string) => readFileSync(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'), one = async (q: string, p: any[] = []) => (await db.query(q, p)).rows[0], bad = (s: number, c?: string) => (e: any) => e.status === s && (!c || e.code === c);
const person = async (plan = 'plus') => { const id = randomUUID(); await db.query('insert into eco_accounts (id, plan, credits_left) values ($1,$2,1000)', [id, plan]); await db.query("insert into eco_users (id, email, name, pass_hash) values ($1,$2,'ทดสอบ','x')", [id, id + '@t.co']); return id; };
const phantom = (id: string, n = 'ws_' + randomUUID().slice(0, 8)) => db.query('insert into eco_workspaces (id, name, owner_id) values ($1,$2,$3)', [n, 'เดิม', id]).then(() => n), raw = (id: string, list: any[]) => db.query('insert into eco_app_state (account_id, data) values ($1,$2)', [id, JSON.stringify({ cur: list[0]?.id, list, spaces: Object.fromEntries(list.map((w) => [w.id, { assets: [] }])) })]);
const save = (u: string, id: string, b: number, data: any) => saveState(db, u, { spaces: { [id]: { base: b, data } } });
before(async () => {
  assert.match(base, /localhost|127\.0\.0\.1/, 'ฐานในเครื่องเท่านั้น'); root = new pg.Pool({ connectionString: base }); await root.query('create database ' + name); const u = new URL(base); u.pathname = '/' + name; db = new pg.Pool({ connectionString: u.toString(), max: 12 });
  for (const f of ['001_ai_credits', '003_app', '004_sources', '005_oauth', '006_party', '007_ai_result', '008_quasar', '009_quasar_link', '010_files_guard', '011_auth', '021_members']) await db.query(sql(f));
});
after(async () => { await db.end(); await root.query('drop database ' + name); await root.end(); });

test('014: จับคู่ของเดิม รันซ้ำได้ผลเดิม id ซ้ำข้ามบัญชีได้ และไม่เดาเมื่อมีหลายพื้นที่', async () => {
  const a = await person(), b = await person(), wa = await phantom(a), wb = await phantom(b); await raw(a, [{ id: 'home', name: 'ร้าน ก' }]); await raw(b, [{ id: 'home', name: 'ร้าน ข' }, { id: 'w2', name: '' }]); for (const [u, w] of [[a, wa], [b, wb]]) await db.query("insert into eco_ai_calls (id, account_id, workspace_id, action, model, credits, held_usd, status) values ($1,$2,$3,'ask','m',1,0,'done')", [randomUUID(), u, w]);
  for (let i = 0; i < 2; i++) await db.query(sql('014_workspace_map')); assert.equal((await one('select workspace_id from eco_space_map where owner_id = $1', [a])).workspace_id, wa); assert.equal((await one('select name from eco_workspaces where id = $1', [wa])).name, 'ร้าน ก');
  const m = (await db.query('select workspace_id, how from eco_space_map where owner_id = $1', [b])).rows; assert.equal(m.length, 2); assert.ok(m.every((x) => x.how === 'new' && x.workspace_id !== wb));
  const r = await one(sql('checks/workspaces')); assert.deepEqual([r.screens, r.matched, r.unmatched_screens, r.unmatched_rows, r.unmatched_ai_calls].map(Number), [3, 3, 0, 1, 1]); assert.equal((await one("select relrowsecurity r from pg_class where relname = 'eco_space_map'")).r, true);
});
test('Workspace: ID ต้องเป็นของบัญชีหรือเป็นสมาชิก และไม่เลือกให้เองเมื่อมีหลายพื้นที่', async () => {
  const a = await person(), b = await person(); await newSpace(db, a, 'w1', 'หนึ่ง', 'ทีม'); assert.equal((await spaceOr(db, a, undefined)).space, 'w1'); await newSpace(db, a, 'w2', 'สอง', 'ทีม');
  const s1 = await spaceOf(db, a, 'w1'), s2 = await spaceOf(db, a, 'w2'); assert.notEqual(s1.id, s2.id); assert.equal(s2.name, 'สอง'); await assert.rejects(spaceOr(db, a, undefined), bad(400, 'ws')); for (const w of ['w1', sid(a, 'w1'), 'ไม่มี', '', null, "' or 1=1"]) await assert.rejects(spaceOf(db, b, w), (e: any) => [400, 404].includes(e.status));
  await db.query("insert into eco_party (code, owner_id, space_id, name) values ('ABC234',$1,'w1','หนึ่ง')", [a]); const j = await joinSpace(db, b, 'ABC234'); assert.equal((await spaceOf(db, b, j.id)).id, s1.id); assert.equal((await spaceOr(db, b, '')).id, s1.id); await assert.rejects(spaceOf(db, b, sid(a, 'w2')), bad(404)); await assert.rejects(joinSpace(db, a, 'ABC234'), bad(400)); await assert.rejects(joinSpace(db, b, 'ZZZZZZ'), bad(404));
  const f = await putFile(db, a, 'w1', 'a.txt', Buffer.from('x')), g = await putFile(db, a, 'w2', 'b.txt', Buffer.from('y')); assert.equal((await forAi(db, b, [{ id: f.id }], await spaceOf(db, b, j.id))).length, 1); await assert.rejects(forAi(db, a, [{ id: g.id }], s1), bad(404)); await assert.rejects(forAi(db, b, [{ id: g.id }], await spaceOf(db, b, j.id)), bad(404));
  await saveState(db, a, { del: [{ id: 'w2', base: 1 }] }); await assert.rejects(spaceOf(db, a, 'w2'), bad(404)); assert.ok((await one('select removed_at from eco_space_map where owner_id = $1 and space_id = $2', [a, 'w2'])).removed_at); assert.ok(await one('select 1 from eco_workspaces where id = $1', [s2.id]));
  await db.query('delete from eco_party_members where member_id = $1', [b]); await assert.rejects(spaceOf(db, b, j.id), bad(404));
});
test('บัญชีที่บันทึกจากรุ่นก่อนและยังไม่ลงทะเบียน: ลงทะเบียนให้ครั้งเดียวแม้เรียกพร้อมกัน', async () => { const a = await person(); await raw(a, [{ id: 'x1', name: 'A' }, { id: 'x2', name: 'B' }]); const r = await Promise.all(Array.from({ length: 10 }, () => spaceOf(db, a, 'x1'))); assert.equal(new Set(r.map((x) => x.id)).size, 1); });
test('บันทึก: รุ่นไม่ตรงไม่เขียนทับ ได้ของล่าสุดกลับ และพื้นที่อื่นในคำขอเดียวกันยังบันทึก', async () => {
  const a = await person(); await newSpace(db, a, 'w1', 'หนึ่ง', 'ทีม'); await newSpace(db, a, 'w2', 'สอง', 'ทีม'); assert.deepEqual((await save(a, 'w1', 1, { n: 'A' })).vers.w1, 2);
  const r = await saveState(db, a, { spaces: { w1: { base: 1, data: { n: 'B' } }, w2: { base: 1, data: { n: 'C' } } } }); assert.deepEqual(r.conflicts, [{ id: 'w1', ver: 2, data: { n: 'A' } }]); assert.equal(r.vers.w2, 2); const s = await loadState(db, a); assert.deepEqual([s.data!.spaces.w1, s.data!.spaces.w2], [{ n: 'A' }, { n: 'C' }]);
  const same2 = await save(a, 'w1', 1, { n: 'A' }); assert.deepEqual([same2.conflicts.length, same2.vers.w1], [0, 2], 'ส่งซ้ำเนื้อเดิมไม่ชนและไม่ขึ้นรุ่น'); assert.deepEqual((await save(a, 'zz', 3, { n: 1 })).conflicts, [{ id: 'zz', ver: 0, gone: true }]);
  const many = await Promise.all(Array.from({ length: 12 }, (_, i) => save(a, 'w1', 2, { n: i }))); assert.equal(many.filter((x) => x.vers.w1 === 3).length, 1, 'เขียนพร้อมกันรุ่นเดียวกัน ผ่านได้คนเดียว'); assert.equal(many.filter((x) => x.conflicts.length).length, 11);
  const d = await saveState(db, a, { del: [{ id: 'w1', base: 2 }] }); assert.equal(d.conflicts[0].ver, 3); assert.ok((await loadState(db, a)).data!.spaces.w1);
});
test('บันทึก: ข้อมูลผิดรูปแบบถูกปฏิเสธและไม่เปลี่ยนอะไร', async () => {
  const a = await person(); await newSpace(db, a, 'w1', 'หนึ่ง', 'ทีม'); const before = JSON.stringify(await loadState(db, a));
  for (const b of [{ spaces: { '__proto__x y': { base: 0, data: {} } } }, { spaces: { constructor: { base: 0, data: {} } } }, { spaces: { w1: { base: -1, data: {} } } }, { spaces: { w1: { base: 1, data: [] } } }, { spaces: { w1: { base: '1', data: {} } } }, { put: [{ id: 'w9', name: ' ' }] }, { put: [{ id: 'p_x', name: 'x' }] }, { put: 'x' }, { del: [{ id: 'w1' }] }] as any[]) await assert.rejects(saveState(db, a, b), bad(400), JSON.stringify(b)); assert.equal(JSON.stringify(await loadState(db, a)), before);
  assert.deepEqual((await save(a, 'p_000000000000', 1, { hack: 1 })).conflicts, [{ id: 'p_000000000000', ver: 0, gone: true }]);
});
test('Workspace ร่วม: เลขรุ่นต่อเนื่อง สมาชิกกับเจ้าของเห็นชุดเดียวกัน และเขียนพร้อมกันไม่หาย', async () => {
  const a = await person(), b = await person(), x = await person(); await newSpace(db, a, 'w1', 'ทีมเรา', 'ทีม'); await save(a, 'w1', 1, { join: 'HACKED', v: 1 }); assert.equal(await one('select 1 from eco_party where owner_id = $1', [a]), undefined, 'รหัสเชิญสร้างที่ server เท่านั้น'); await db.query("insert into eco_party (code, owner_id, space_id, name) values ('TEAM22',$1,'w1','ทีมเรา')", [a]); const v0 = (await loadState(db, a)).vers.w1; assert.equal(v0, 2); const p = (await joinSpace(db, b, 'TEAM22')).id; assert.equal((await loadState(db, a)).vers.w1, v0, 'เจ้าของที่เปิดค้างไว้ไม่ชนเอง');
  assert.equal((await save(b, p, v0, { join: 'TEAM22', v: 2 })).vers[p], v0 + 1); assert.deepEqual((await loadState(db, a)).data!.spaces.w1.v, 2); const c = await save(a, 'w1', v0, { join: 'TEAM22', v: 3 }); assert.deepEqual([c.conflicts[0].ver, c.conflicts[0].data.v], [v0 + 1, 2]);
  const r = await Promise.all([save(a, 'w1', v0 + 1, { v: 'a' }), save(b, p, v0 + 1, { v: 'b' })]); assert.equal(r.filter((y) => y.conflicts.length).length, 1); assert.deepEqual((await loadState(db, a)).data!.spaces.w1, (await loadState(db, b)).shared[0].data); assert.equal((await save(x, p, v0 + 2, { v: 'x' })).conflicts[0].gone, true);
  const ch = await changes(db, b, { [p]: v0 }); assert.deepEqual([ch.spaces.length, ch.spaces[0].shared, ch.spaces[0].ver], [1, true, v0 + 2]); assert.equal((await changes(db, b, { [p]: v0 + 2, '@': 9 })).spaces.length, 0);
  await db.query('delete from eco_party_members where member_id = $1', [b]); assert.equal((await loadState(db, a)).vers.w1, v0 + 2, 'สมาชิกออกแล้วเลขรุ่นไม่ถอย'); assert.deepEqual((await changes(db, b, { [p]: 1 })).gone, [p]);
  const loop = await Promise.all(Array.from({ length: 8 }, (_, i) => i % 2 ? save(a, 'w1', 1, { i }) : joinSpace(db, x, 'TEAM22'))); assert.equal(loop.length, 8);
});
test('เช็กของใหม่: ส่งเฉพาะที่เปลี่ยน และเปลี่ยนชื่อ/เพิ่ม/ลบ Workspace ไปถึงอีกเครื่อง', async () => {
  const a = await person(); await newSpace(db, a, 'w1', 'หนึ่ง', 'ทีม'); await newSpace(db, a, 'w2', 'สอง', 'ทีม'); const have = (await loadState(db, a)).vers; assert.deepEqual(await changes(db, a, have), { spaces: [], gone: [] }); await saveState(db, a, { put: [{ id: 'w1', name: 'ชื่อใหม่' }], del: [{ id: 'w2', base: 1 }] }); const c = await changes(db, a, have); assert.deepEqual(c.gone, ['w2']); assert.equal(c.list!.items[0].name, 'ชื่อใหม่'); assert.equal((await spaceOf(db, a, 'w1')).name, 'ชื่อใหม่'); assert.deepEqual(await changes(db, await person(), {}), { spaces: [], gone: [] });
});
test('หน้าที่เปิดค้างจากรุ่นก่อน: ยังบันทึกได้ และไม่ลบ Workspace ที่ไม่รู้จัก', async () => { const a = await person(); await newSpace(db, a, 'w1', 'หนึ่ง', 'ทีม'); await newSpace(db, a, 'w2', 'สอง', 'ทีม'); await saveOld(db, a, { cur: 'w1', list: [{ id: 'w1', name: 'หนึ่ง' }], spaces: { w1: { old: 1 } } }); const s = await loadState(db, a); assert.deepEqual(s.data!.spaces.w1, { old: 1 }); assert.ok(s.data!.spaces.w2); assert.equal(s.vers.w1, 2); });

const S = (x = {}) => ({ assets: [{ id: 'a', name: 'ก', v: 1 }, { id: 'b', name: 'ข', v: 1 }], teams: { t: { name: 'ทีม' } }, notes: [], org: { id: 'main', name: 'ผัง', nodes: [] }, ...x });
test('รวม: แก้คนละชิ้นได้ครบ แก้ชิ้นเดียวกันต้องถาม และของที่ลบไม่กลับมา', () => {
  const b = S(), B = sums(b), mine = S({ assets: [{ id: 'n1', name: 'ใหม่ของฉัน' }, { id: 'a', name: 'ก', v: 2 }, b.assets[1]] }), theirs = S({ assets: [{ id: 'n2', name: 'ใหม่ของเขา' }, b.assets[0]], teams: { t: { name: 'ทีม' }, u: { name: 'สอง' } } });
  const r = merge(mine, theirs, B); assert.deepEqual(r.clash, []); assert.deepEqual(r.data.assets.map((x: any) => x.id), ['n2', 'n1', 'a']); assert.equal(r.data.assets[2].v, 2); assert.ok(r.data.teams.u);
  const l = S({ assets: [{ id: 'a', name: 'ก', v: 'ฉัน' }, b.assets[1]] }), s = S({ assets: [{ id: 'a', name: 'ก', v: 'เขา' }, b.assets[1]] }), c = merge(l, s, B); assert.deepEqual(c.clash, [{ key: 'assets', id: 'a', name: 'ก' }]); assert.equal(merge(l, s, B, 'mine').data.assets[0].v, 'ฉัน'); assert.equal(merge(l, s, B, 'theirs').data.assets[0].v, 'เขา');
  const del = merge(S({ assets: [b.assets[1]] }), S({ assets: [{ id: 'a', name: 'ก', v: 9 }, b.assets[1]] }), B); assert.equal(del.clash.length, 1, 'ฝั่งหนึ่งลบ อีกฝั่งแก้ = ถาม'); assert.deepEqual(merge(S({ notes: [{ id: '1' }] }), S({ notes: [{ id: '2' }] }), B).clash, []); assert.deepEqual(merge(S({ rank: { a: 1 } }), S({ rank: { a: 2 } }), B).clash, [], 'ค่าที่ระบบจดเองไม่ถาม');
});
test('รวม: ลำดับช่องไม่มีผล ค่าเริ่มต้นที่หน้าจอเติมไม่นับเป็นการแก้', () => { assert.ok(same({ a: 1, b: { c: 1, d: undefined } }, { b: { c: 1 }, a: 1 })); assert.equal(dirty({ fresh: true, assets: [], teams: {}, meet: null }, sums({ fresh: true })), false); assert.equal(dirty({ fresh: true, assets: [{ id: 'x' }] }, sums({ fresh: true })), true); assert.equal(dirty({}, sums({ a: 1 })), true); assert.equal(dirty({ a: 1 }), true); });

test('รวมโครงสร้าง: เพิ่มคนละกล่องได้ครบ แก้กล่องเดียวกันถามเฉพาะกล่องนั้น Workspace ใหม่ไม่ถามเพราะค่าตั้งต้น', () => {
  const ceo = { id: 'ceo', name: 'ผู้บริหาร' }, x = { id: 'x', name: 'ขาย' }, org = (nodes: any[], links: any[] = []) => ({ org: { id: 'main', name: 'หลัก', nodes, links } }), base = org([ceo, x], [{ id: 'l', a: 'ceo', b: 'x' }]), B = sums(base);
  const add = merge(org([ceo, x, { id: 'p', name: 'คอม' }], base.org.links), org([ceo, x, { id: 'q', name: 'มือถือ' }], base.org.links), B);
  assert.deepEqual(add.clash, []); assert.deepEqual(add.data.org.nodes.map((n: any) => n.id), ['ceo', 'x', 'p', 'q']); assert.equal(add.data.org.links.length, 1);
  const cut = merge(org([ceo]), org([ceo, x, { id: 'q', name: 'ใหม่' }], [...base.org.links, { id: 'm', a: 'x', b: 'q' }]), B); assert.deepEqual(cut.clash, []); assert.deepEqual(cut.data.org.nodes.map((n: any) => n.id), ['ceo', 'q']); assert.deepEqual(cut.data.org.links, [], 'เส้นไปกล่องที่ลบแล้วไม่ค้าง');
  const l = org([ceo, { ...x, name: 'ของฉัน' }], base.org.links), s = org([{ ...ceo, name: 'ประธาน' }, { ...x, name: 'ของเขา' }], base.org.links), c = merge(l, s, B); assert.deepEqual(c.clash, [{ key: 'org', id: 'x', name: 'ของฉัน' }]);
  assert.deepEqual(merge(l, s, B, 'mine').data.org.nodes.map((n: any) => n.name), ['ประธาน', 'ของฉัน']); assert.deepEqual(merge(l, s, B, 'theirs').data.org.nodes.map((n: any) => n.name), ['ประธาน', 'ของเขา']);
  assert.equal(merge(org([ceo]), org([{ ...ceo, name: 'แก้' }, x], base.org.links), B).clash.length, 0, 'ลบคนละกล่องกับที่อีกฝั่งแก้'); assert.equal(merge(org([ceo]), org([ceo, { ...x, name: 'แก้' }], base.org.links), B).clash.length, 1, 'ฝั่งหนึ่งลบ อีกฝั่งแก้ = ถาม');
  const first = merge({ ...org([ceo]), folders: [{ id: 'f' }] }, org([ceo, x]), sums({ real: 1 })); assert.deepEqual(first.clash, []); assert.deepEqual(first.data.org.nodes.map((n: any) => n.id), ['ceo', 'x']);
  const old = structuredClone(B); delete old.org.d; assert.equal(merge(org([ceo, x, { id: 'p' }], base.org.links), org([ceo, x, { id: 'q' }], base.org.links), old).clash.length, 1, 'รุ่นที่จดไว้ก่อนหน้านี้ยังถาม ไม่เดา');
});
