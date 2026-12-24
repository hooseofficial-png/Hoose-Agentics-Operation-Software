// ออฟฟิศกับ Postgres จริง · Claude จำลองทั้ง Messages และ Batches API (เฉพาะในเทสต์)
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { brief, meet, start, status, cancel, task } from '../src/office.ts';
import { closeStale, cid } from '../src/batch.ts';
import { problems } from '../src/problems.ts';
import { newSpace, joinSpace } from '../src/state.ts';
import { merge, sums } from '../../lib/merge.ts';
const base = process.env.TEST_DATABASE_URL ?? '', name = 'office_test_' + process.pid; let root: pg.Pool, db: pg.Pool, server: http.Server, env: any;
const sql = (f: string) => readFileSync(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'), one = async (q: string, p: any[] = []) => (await db.query(q, p)).rows[0], bad = (s: number, c?: string) => (e: any) => e.status === s && (!c || e.code === c);
const FILES = { summary: 'สรุป', files: [{ name: 'แผน', by: 'นักวางแผน', text: 'เนื้อหาจริง' }] };
let q: any; const usage = { input_tokens: 1000, output_tokens: 500 }, answer = (d: any, stop = 'end_turn') => ({ model: 'claude-sonnet-5-5-20260901', stop_reason: stop, usage, content: [{ type: 'text', text: JSON.stringify(d) }] });
const person = async (plan = 'plus', credits = 100) => { const id = randomUUID(); await db.query('insert into eco_accounts (id, plan, credits_left) values ($1,$2,$3)', [id, plan, credits]); await db.query("insert into eco_users (id, email, name, pass_hash) values ($1,$2,'ทดสอบ','x')", [id, id + '@t.co']); await newSpace(db, id, 'w1', 'ร้านกาแฟ', 'ทีม'); return id; };
const left = async (id: string) => (await one('select credits_left n from eco_accounts where id = $1', [id])).n, rid = () => randomUUID().replace(/-/g, '');
const agents = [{ key: 'planner', name: 'นักวางแผน', duty: 'วางแผน', knows: 'ร้านนี้ปิดวันจันทร์' }], room = { name: 'Marketing' };
const job = (x = {}) => ({ ws: 'w1', requestId: rid(), objective: 'เปิดสาขาใหม่ โทร 081-234-5678', room, agents, outline: { summary: 's', steps: ['1'], assign: [] }, ...x });
const old = (me: string, id: string, min = 20) => db.query("update eco_ai_calls set at = now() - $2 * interval '1 minute' where id = $1", [me + ':' + id, min]);
before(async () => {
  assert.match(base, /localhost|127\.0\.0\.1/, 'ฐานในเครื่องเท่านั้น'); root = new pg.Pool({ connectionString: base }); await root.query('create database ' + name); const u = new URL(base); u.pathname = '/' + name; db = new pg.Pool({ connectionString: u.toString(), max: 12 });
  for (const f of ['001_ai_credits', '003_app', '004_sources', '005_oauth', '006_party', '007_ai_result', '008_quasar', '009_quasar_link', '010_files_guard', '011_auth', '014_workspace_map', '012_office', '012_office', '015_office_jobs', '015_office_jobs', '021_members', '021_members', '016_outcomes', '016_outcomes', '017_sandbox_outcomes', '017_sandbox_outcomes', '018_asset_jobs', '018_asset_jobs', '026_quark_owner', '029_deep', '029_deep', '030_run_caps']) await db.query(sql(f));
  await db.query('update eco_ai_settings set enabled = true, month_cap_usd = 1000');
  server = http.createServer((r, w) => { let t = ''; r.on('data', (d) => t += d); r.on('end', () => {
    const json = (s: number, x: any) => { w.writeHead(s, { 'content-type': 'application/json' }); w.end(typeof x === 'string' ? x : JSON.stringify(x)); }, p = r.url!, b = t ? JSON.parse(t) : null, m = p.match(/batches\/(b\d+)(\/\w+)?$/);
    if (p.endsWith('count_tokens')) return q.count ? json(q.count, {}) : json(200, { input_tokens: q.tokens ?? 900 });
    if (m) { const x = q.batches.find((y: any) => y.id === m[1]); if (!x) return json(404, {}); if (m[2] === '/cancel') { q.cancels++; x.processing_status = 'canceling'; return json(200, x); } if (m[2] === '/results') return json(200, x.requests.map((y: any) => JSON.stringify({ custom_id: y.custom_id, result: q.result })).join('\n')); return json(200, { ...x, requests: undefined, results_url: x.processing_status === 'ended' ? 'https://elsewhere.example/' + x.id : null }); }
    if (p.startsWith('/v1/messages/batches?')) return json(q.list ?? 200, { data: q.batches.map((x: any) => ({ ...x, results_url: x.processing_status === 'ended' ? 'x' : null })), has_more: false });
    if (p === '/v1/messages/batches') { q.sent.push(b); if (q.batch) return json(q.batch, {}); const x = { id: 'b' + (q.batches.length + 1), created_at: new Date(q.at ?? Date.now()).toISOString(), processing_status: 'in_progress', requests: b.requests }; q.batches.push(x); return q.drop ? w.destroy() : json(200, x); }
    q.sent.push(b); json(200, answer(q.data)); }); }).listen(0);
  await new Promise((f) => server.once('listening', f)); env = { ANTHROPIC_API_KEY: 'test-only', ANTHROPIC_BASE_URL: 'http://127.0.0.1:' + (server.address() as any).port };
});
beforeEach(() => { q = { sent: [], batches: [], cancels: 0, result: { type: 'succeeded', message: answer(FILES) }, data: {} }; });
after(async () => { server.close(); server.closeAllConnections(); await db.end(); await root.query('drop database ' + name); await root.end(); });

test('วางโครง: ผูก Workspace จริง ปิดบังข้อมูล ส่งกติกาจากโครงสร้าง และตัดงานของ Agent ที่ไม่อยู่ในห้อง', async () => {
  const me = await person(); q.data = { summary: 's', steps: ['a'], ctas: [], assign: [{ key: 'planner', task: 'x' }, { key: 'คนอื่น', task: 'y' }] }; const b = { ...job(), rules: { text: 'ทำตามแผน', from: ['ผู้บริหาร'], to: [] } }, g = await brief(db, env, me, b), r: any = g.r;
  assert.equal(r.ok, true); assert.equal(g.job.joined, false); assert.deepEqual((await status(db, env, me, 'w1', b.requestId)).data, r.data, 'ถามผลภายหลังได้ชุดที่ตัดแล้วเหมือนกัน'); assert.deepEqual(r.data.assign.map((x: any) => x.key), ['planner']); const sent = JSON.stringify(q.sent[0]); assert.doesNotMatch(sent, /081-234/); assert.match(sent, /ทำตามแผน/); assert.match(sent, /ร้านกาแฟ/); assert.equal(await left(me), 99);
  const c = await one('select workspace_id from eco_ai_calls where id = $1', [me + ':' + b.requestId]), w = await one("select workspace_id from eco_space_map where owner_id = $1 and space_id = 'w1'", [me]); assert.equal(c.workspace_id, w.workspace_id);
  const again = await brief(db, env, me, b); assert.deepEqual([again.job.joined, again.r], [true, undefined]); assert.equal(await left(me), 99); assert.equal(q.sent.length, 1);
});
test('ข้อมูลผิด Workspace คนอื่น ห้องไม่มี Agent และยังไม่มี Outline: ปฏิเสธโดยไม่หัก credits', async () => {
  const me = await person(), other = await person(); await newSpace(db, other, 'w9', 'ลับ', 'ทีม');
  for (const f of [brief, start]) { await assert.rejects(f(db, env, me, job({ ws: 'w9' })), bad(404, 'ws_unknown')); await assert.rejects(f(db, env, me, job({ ws: undefined })), bad(400, 'ws')); await assert.rejects(f(db, env, me, job({ agents: [] })), bad(400, 'no_agents')); await assert.rejects(f(db, env, me, job({ objective: ' ' })), bad(400)); await assert.rejects(f(db, env, me, job({ requestId: 'x' })), bad(400)); }
  await assert.rejects(start(db, env, me, job({ outline: null })), bad(400)); await assert.rejects(meet(db, env, me, { ws: 'w1', requestId: rid(), topic: 'x', rooms: [] }), bad(400, 'no_agents')); await assert.rejects(status(db, env, me, 'w1', rid()), bad(404)); assert.equal(await left(me), 100); assert.equal(q.sent.length, 0);
});
test('ประชุม: ส่งผลงานและกติกาของแต่ละฝ่ายให้ Claude หัก 2 credits', async () => { const me = await person(); q.data = { turns: [], items: [] }; const { r }: any = await meet(db, env, me, { ws: 'w1', requestId: rid(), topic: 'เปิดสาขา', rooms: [{ name: 'Legal', rep: 'ทนาย', out: 'สัญญาเช่า' }] }); assert.equal(r.ok, true); assert.match(JSON.stringify(q.sent[0]), /สัญญาเช่า/); assert.equal(await left(me), 98); });
test('รันห้อง: จอง 15 credits รอคิว ได้ไฟล์จริง คิดครึ่งราคา และส่งซ้ำไม่สร้างงานซ้ำ', async () => {
  const me = await person(), b = job(); const all = await Promise.all([1, 2, 3, 4].map(() => start(db, env, me, b))); assert.ok(all.every((x) => x.ok)); assert.equal(q.batches.length, 1); assert.equal(await left(me), 85); assert.match(JSON.stringify(q.sent[0]), /ปิดวันจันทร์/); assert.doesNotMatch(JSON.stringify(q.sent[0]), /081-234/);
  assert.equal((await status(db, env, me, 'w1', b.requestId)).state, 'run'); await assert.rejects(status(db, env, await person(), 'w1', b.requestId), bad(404)); q.batches[0].processing_status = 'ended';
  const got = await Promise.all([1, 2, 3].map(() => status(db, env, me, 'w1', b.requestId))); assert.ok(got.every((x) => x.state === 'done')); assert.deepEqual(got[0].data, FILES); assert.deepEqual((await status(db, env, me, 'w1', b.requestId)).data, FILES);
  const c = await one('select status, cost_usd::float c from eco_ai_calls where id = $1', [me + ':' + b.requestId]); assert.equal(c.status, 'done'); assert.ok(Math.abs(c.c - (1000 * 2 + 500 * 10) / 1e6 / 2) < 1e-9); assert.equal(await left(me), 85);
});
test('คิวล้มเหลว คำตอบไม่ครบ หรือไม่มีไฟล์: คืน credits ครั้งเดียวและบอกเหตุผล', async () => {
  for (const [result, why] of [[{ type: 'errored' }, 'claude'], [{ type: 'expired' }, 'timeout'], [{ type: 'succeeded', message: answer(FILES, 'max_tokens') }, 'cut'], [{ type: 'succeeded', message: answer(FILES, 'refusal') }, 'refused'], [{ type: 'succeeded', message: answer({ summary: '', files: [] }) }, 'bad_answer']] as any[]) {
    const me = await person(), b = job(); await start(db, env, me, b); q.batches.at(-1).processing_status = 'ended'; q.result = result; const r = await Promise.all([1, 2, 3].map(() => status(db, env, me, 'w1', b.requestId))); assert.ok(r.every((x) => x.state === 'failed' && x.reason === why), why); assert.equal(await left(me), 100, why);
  }
});
test('ยาวเกินที่จองงบไว้ Claude ปฏิเสธ หรือ credits ไม่พอ: ไม่มีงานค้างในคิว', async () => {
  const me = await person(); q.tokens = 99999; assert.equal(((await start(db, env, me, job())) as any).reason, 'too_long'); q.tokens = 900; q.batch = 400; assert.equal(((await start(db, env, me, job())) as any).reason, 'claude'); assert.equal(await left(me), 100); const poor = await person('plus', 14); assert.equal(((await start(db, env, poor, job())) as any).reason, 'credits'); assert.equal((await one("select count(*)::int n from eco_ai_calls where account_id = $1 and status = 'open'", [me])).n, 0);
});
test('รันห้องแบบคิดลึก: ใช้ Opus จอง 35 credits รับผลและยกเลิกได้เหมือนงานปกติ', async () => {
  const me = await person(), b = job({ deep: true }), n = q.batches.length; assert.equal((await start(db, env, me, b)).ok, true); assert.equal(await left(me), 65); assert.match(JSON.stringify(q.sent.at(-1)), /claude-opus-5-5/); assert.equal(q.batches[n].requests[0].params.max_tokens, 10000);
  q.batches[n].processing_status = 'ended'; q.result = { type: 'succeeded', message: answer(FILES) }; assert.equal((await status(db, env, me, 'w1', b.requestId)).state, 'done'); assert.equal(await left(me), 65);
  const c = job({ deep: true }); await start(db, env, me, c); await cancel(db, env, me, 'w1', c.requestId); q.batches[n + 1].processing_status = 'ended'; q.result = { type: 'canceled' }; assert.equal((await status(db, env, me, 'w1', c.requestId)).state, 'cancelled'); assert.equal(await left(me), 65);
});
test('ยกเลิก: รอ Claude ยืนยันก่อนคืน credits · ถ้าทำเสร็จก่อนยังได้ผลงาน · คนอื่นยกเลิกไม่ได้', async () => {
  const me = await person(), b = job(); await start(db, env, me, b); await assert.rejects(cancel(db, env, await person(), 'w1', b.requestId), bad(404)); assert.equal(q.cancels, 0);
  const r = await cancel(db, env, me, 'w1', b.requestId); assert.deepEqual([r.state, r.stopping, q.cancels], ['run', true, 1]); assert.equal(await left(me), 85); q.batches[0].processing_status = 'ended'; q.result = { type: 'canceled' }; assert.equal((await status(db, env, me, 'w1', b.requestId)).state, 'cancelled'); assert.equal((await status(db, env, me, 'w1', b.requestId)).state, 'cancelled'); assert.equal(await left(me), 100); assert.ok(!(await problems(db as any, { id: me, plan: 'plus' }, 'w1')).some((x) => /รันงาน/.test(x.text)), 'ยกเลิกเองไม่นับเป็นปัญหา');
  const c = job(); await start(db, env, me, c); await cancel(db, env, me, 'w1', c.requestId); q.batches[1].processing_status = 'ended'; q.result = { type: 'succeeded', message: answer(FILES) }; assert.equal((await status(db, env, me, 'w1', c.requestId)).state, 'done');
});
test('A-01: ส่งแล้วสายหลุด ไม่เดา · เกิน 10 นาทีถาม Claude ก่อน ถ้างานถึงแล้วรับผล ถ้าไม่ถึงคืน credits', async () => {
  const me = await person(), b = job(); q.drop = true; q.at = Date.now() - 20 * 60_000; assert.equal((await start(db, env, me, b)).ok, true); assert.equal((await status(db, env, me, 'w1', b.requestId)).state, 'run'); assert.equal(await left(me), 85); await old(me, b.requestId);
  assert.equal((await status(db, env, me, 'w1', b.requestId)).state, 'run', 'คิวยังไม่จบ ยังสรุปไม่ได้'); q.list = 500; q.batches[0].processing_status = 'ended'; assert.equal((await status(db, env, me, 'w1', b.requestId)).state, 'run', 'ถาม Claude ไม่ได้ ห้ามปิดงาน'); q.list = 200;
  assert.equal((await status(db, env, me, 'w1', b.requestId)).state, 'done'); assert.equal(await left(me), 85); assert.equal(q.sent.length, 1, 'ไม่สร้างงานซ้ำ');
  const c = job(); q.drop = false; q.batch = 503; assert.equal((await start(db, env, me, c)).ok, true); await old(me, c.requestId); assert.equal((await status(db, env, me, 'w1', c.requestId)).state, 'failed'); assert.equal(await left(me), 85);
});
test('A-01: งานตอบทันทีที่ค้างเกิน 10 นาทีคืน credits ครั้งเดียว งานที่เพิ่งเริ่มไม่ถูกแตะ', async () => {
  const me = await person(), ids = [rid(), rid()]; for (const i of ids) await db.query("select eco_ai_begin($1,$2,null,'brief','claude-haiku-5-5',0.001)", [me + ':' + i, me]); await old(me, ids[0]); assert.equal(await left(me), 98); await Promise.all([1, 2, 3].map(() => closeStale(db, env, me))); assert.equal(await left(me), 99);
  const s = (await db.query('select status, cost_usd from eco_ai_calls where account_id = $1 order by at', [me])).rows; assert.deepEqual(s.map((x) => x.status), ['refunded', 'open']); assert.equal(s[0].cost_usd, null, 'คงงบที่จองไว้'); assert.ok((await problems(db as any, { id: me, plan: 'plus' }, 'w1')).some((x) => /วางโครงห้อง/.test(x.text) && x.page === 'Office') );
});
test('F-01: ผลงานเก็บถาวรครั้งเดียว ชื่อและเนื้อหาตรง · เกิน 7 วันยังเปิดได้ · ผลเก่าที่ไม่เคยเก็บบอกตามจริง', async () => {
  const { a: me, b, p } = await shared(), k = job(); await start(db, env, me, k); q.batches[0].processing_status = 'ended'; await Promise.all([status(db, env, me, 'w1', k.requestId), status(db, env, b, p, k.requestId), status(db, env, me, 'w1', k.requestId)]);
  const o = (await db.query('select o.*, r.body, r.round from eco_outcomes o join eco_outcome_rounds r on r.outcome_id = o.id where o.request_id = $1', [me + ':' + k.requestId])).rows; assert.equal(o.length, 1); assert.match(o[0].name, /เปิดสาขาใหม่.* · Marketing/); assert.equal(o[0].body.sections[0].points[0], 'เนื้อหาจริง'); assert.equal(o[0].body.sections[0].who, 'นักวางแผน');
  await db.query('update eco_ai_calls set result = null where id = $1', [me + ':' + k.requestId]); for (const [u, w] of [[me, 'w1'], [b, p]]) { const x = await status(db, env, u, w, k.requestId); assert.deepEqual([x.state, x.data], ['done', FILES]); }
  await db.query('delete from eco_outcomes where request_id = $1', [me + ':' + k.requestId]); const x = await status(db, env, me, 'w1', k.requestId); assert.deepEqual([x.state, x.reason], ['failed', 'expired']); assert.equal((await one("select relrowsecurity r from pg_class where relname = 'eco_ai_batches'")).r, true); assert.equal(cid('a').length, 40);
});
// ---- A-02: งานเป็นของ Workspace
const shared = async () => { const a = await person(), b = await person(), code = 'T' + randomUUID().replace(/[^A-Z0-9]/gi, '').slice(0, 5).toUpperCase(); await db.query("insert into eco_party (code, owner_id, space_id, name) values ($1,$2,'w1','ร่วม')", [code, a]); return { a, b, p: (await joinSpace(db as any, b, code)).id }; };
const rows = async (a: string, b: string, k: string) => (await db.query('select id, account_id, status, credits from eco_ai_calls where account_id = any($1) and action = $2', [[a, b], k])).rows;
test('A-02: สองคนอนุมัติห้องเดียวกันพร้อมกัน 20 คำขอ ได้งานเดียว หักคนเดียวครั้งเดียว และได้ผลเดียวกัน', async () => {
  const { a, b, p } = await shared(), key = 'ro1-r-mkt-2'; const all = await Promise.all(Array.from({ length: 20 }, (_, i) => i % 2 ? start(db, env, a, job({ requestId: key })) : start(db, env, b, job({ ws: p, requestId: key })))) as any[];
  assert.ok(all.every((x) => x.ok && x.job.id === key)); assert.equal(new Set(all.map((x) => x.job.by)).size, 1); assert.equal(all.filter((x) => !x.job.joined).length, 1); assert.equal(q.batches.length, 1); assert.equal((await rows(a, b, 'run')).length, 1); assert.equal(await left(a) + await left(b), 185);
  q.batches[0].processing_status = 'ended'; const [x, y] = await Promise.all([status(db, env, a, 'w1', key), status(db, env, b, p, key)]); assert.deepEqual(x.data, FILES); assert.deepEqual(await status(db, env, a, 'w1', key), await status(db, env, b, p, key)); assert.ok(x.end && y.state === 'done'); assert.equal(await left(a) + await left(b), 185);
});
test('A-02: เครื่องที่ข้อมูลเก่ากว่ากดครั้งที่ต่างกัน ได้งานที่กำลังทำอยู่ · ทำเสร็จแล้วไม่รันซ้ำ · ล้มเหลวแล้วลองใหม่ได้', async () => {
  const { a, b, p } = await shared(), go = (u: string, w: string, n: number) => start(db, env, u, job({ ws: w, requestId: 'ro2-r-mkt-' + n })) as any; await go(a, 'w1', 2); assert.equal((await go(b, p, 3)).job.id, 'ro2-r-mkt-2'); q.batches[0].processing_status = 'ended'; q.result = { type: 'errored' };
  assert.equal((await status(db, env, b, p, 'ro2-r-mkt-2')).state, 'failed'); assert.equal(await left(a), 100); assert.equal((await go(b, p, 4)).job.joined, false); assert.equal(await left(b), 85); q.batches[1].processing_status = 'ended'; q.result = { type: 'succeeded', message: answer(FILES) }; assert.equal((await status(db, env, a, 'w1', 'ro2-r-mkt-4')).state, 'done');
  const again = await go(a, 'w1', 5); assert.deepEqual([again.job.joined, again.job.id], [true, 'ro2-r-mkt-4']); assert.equal(q.batches.length, 2); assert.equal((await start(db, env, a, job({ requestId: 'ro2-r-fin-2' })) as any).job.joined, false, 'คนละห้องไม่เกี่ยวกัน');
});
test('A-02: วางโครงและประชุมพร้อมกันสองคน ถาม Claude ครั้งเดียว · credits ไม่พอไม่ล็อกห้องไว้', async () => {
  const { a, b, p } = await shared(); q.data = { summary: 's', steps: ['a'], ctas: [], assign: [] }; const r = await Promise.all([brief(db, env, a, job({ requestId: 'bo3-r-mkt-1' })), brief(db, env, b, job({ ws: p, requestId: 'bo3-r-mkt-1' }))]); assert.deepEqual(r.map((x) => x.job.joined).sort(), [false, true]); assert.equal(q.sent.length, 1); assert.equal((await status(db, env, b, p, 'bo3-r-mkt-1')).data.summary, 's');
  q.data = { turns: [], items: [] }; const m = (u: string, ws: string) => meet(db, env, u, { ws, requestId: 'mt5-meet-1', topic: 'x', rooms: [{ name: 'A', rep: 'a' }] }); await Promise.all([m(a, 'w1'), m(b, p)]); assert.equal(q.sent.length, 2);
  await db.query('update eco_accounts set credits_left = 3 where id = $1', [b]); assert.equal((await start(db, env, b, job({ ws: p, requestId: 'ro3-r-mkt-2' })) as any).reason, 'credits'); assert.equal((await start(db, env, a, job({ requestId: 'ro3-r-mkt-2' })) as any).job.joined, false);
});
test('A-02: คนนอกเห็นหรือยกเลิกงานไม่ได้ · สมาชิกที่ไม่ได้สั่งยกเลิกไม่ได้ · เจ้าของ Workspace ยกเลิกได้และคืน credits ให้คนจ่าย', async () => {
  const { a, b, p } = await shared(), out = await person(), key = 'ro4-r-mkt-1'; await start(db, env, b, job({ ws: p, requestId: key })); await assert.rejects(status(db, env, out, p, key), bad(404)); await assert.rejects(status(db, env, out, 'w1', key), bad(404)); await assert.rejects(cancel(db, env, out, p, key), bad(404)); assert.equal(q.cancels, 0);
  assert.equal((await cancel(db, env, a, 'w1', key)).stopping, true); q.batches[0].processing_status = 'ended'; q.result = { type: 'canceled' }; assert.equal((await status(db, env, a, 'w1', key)).state, 'cancelled'); assert.deepEqual([await left(a), await left(b)], [100, 100]);
  const k2 = 'ro4-r-fin-1'; await start(db, env, a, job({ requestId: k2 })); await assert.rejects(cancel(db, env, b, p, k2), bad(403)); await db.query('delete from eco_party_members where member_id = $1', [b]); await assert.rejects(status(db, env, b, p, k2), bad(404));
});
test('A-02: งานที่ส่งก่อนมี 015 ยังรับผลได้เฉพาะคนสั่ง', async () => { const me = await person(), b = job(); await start(db, env, me, b); await db.query('delete from eco_office_jobs where request_id = $1', [me + ':' + b.requestId]); q.batches[0].processing_status = 'ended'; assert.equal((await status(db, env, me, 'w1', b.requestId)).state, 'done'); });
test('รวมข้อมูล: สองเครื่องกดห้องเดียวกันไม่ถามคน แต่คำกำชับที่พิมพ์ชนกับการอนุมัติยังถาม', () => {
  const w = (x: any) => ({ work: { r: { oid: 'o1', phase: 'review', prompt: '', ...x } } }), base = sums(w({})), m = (l: any, s: any) => merge(w(l), w(s), base); assert.equal(m({ phase: 'run', by: 'a', at: 1 }, { phase: 'run', by: 'b', at: 2 }).clash.length, 0); assert.equal(m({ phase: 'run', by: 'a' }, { phase: 'done' }).data.work.r.phase, 'done'); assert.equal(m({ phase: 'done' }, { phase: 'run', by: 'a' }).data.work.r.phase, 'done'); assert.equal(m({ prompt: 'เพิ่ม' }, { phase: 'run' }).clash.length, 1); assert.equal(m({ oid: 'o2', phase: 'run' }, { phase: 'run', by: 'b' }).clash.length, 1);
});

// ---- O-02.1: สั่งงาน
const OK = { summary: 's', steps: ['เขียน'], ctas: [], assign: [{ key: 'planner', task: 'เขียน' }] }, tid = () => 't' + randomUUID().replace(/-/g, '').slice(0, 10);
const ord = (id: string, n = 1, x: any = {}) => ({ ws: 'w1', requestId: 'b' + id + '-' + n, room, agents, budget: 18, files: [], ...x, task: { text: 'เขียนโพสต์เปิดตัวเมนู โทร 081-234-5678', ...(x.task ?? {}) } });
const send = async (me: string, b: any) => { const a = await one('select plan, credits_left n from eco_accounts where id = $1', [me]); return task(db, env, me, b, { plan: a.plan, credits: a.n }); };
const opened = () => { for (const b of q.batches) b.processing_status = 'ended'; };
test('O-02.1: สั่งงานโดยไม่มี Objective ข้อมูลพอเริ่มทันที หัก 16 ครั้งเดียว แม้ส่งและถามซ้ำพร้อมกัน', async () => {
  const me = await person(), id = tid(); q.data = OK; const all = await Promise.all([1, 2, 3, 4].map(() => send(me, ord(id)))); assert.equal(all.filter((x) => !x.job.joined).length, 1);
  await Promise.all([1, 2, 3, 4].map(() => status(db, env, me, 'w1', 'r' + id + '-1'))); assert.equal(q.batches.length, 1); assert.equal(await left(me), 84); const sent = JSON.stringify(q.sent); assert.match(sent, /เขียนโพสต์เปิดตัวเมนู/); assert.doesNotMatch(sent, /081-234/); assert.doesNotMatch(JSON.stringify(q.sent[0].messages), /objective/);
  opened(); assert.equal((await status(db, env, me, 'w1', 'r' + id + '-1')).state, 'done'); await send(me, ord(id)); assert.equal(await left(me), 84); assert.equal(q.batches.length, 1); assert.match((await one('select name from eco_outcomes where request_id = $1', [me + ':r' + id + '-1'])).name, /เขียนโพสต์.*Marketing/);
});
test('O-02.1: ข้อมูลไม่พอ ถามก่อน ไม่เริ่ม ไม่เก็บคำสั่งไว้ที่ server · ตอบแล้วเริ่มต่อ · เริ่มเลยก็ได้ · รวมทุกครั้งอยู่ในเพดาน', async () => {
  const me = await person(), id = tid(); q.data = { ...OK, ctas: ['ส่งเป็นรูปแบบไหน'] }; const g: any = await send(me, ord(id)); assert.deepEqual(g.r.data.ctas, ['ส่งเป็นรูปแบบไหน']); assert.equal(q.batches.length, 0); assert.equal(await left(me), 99); await assert.rejects(status(db, env, me, 'w1', 'r' + id + '-1'), bad(404)); assert.equal((await one('select about from eco_office_jobs where request_id = $1', [me + ':b' + id + '-1'])).about, null);
  q.data = OK; await send(me, ord(id, 2, { task: { qa: [{ q: 'ส่งเป็นรูปแบบไหน', a: 'ตารางสามคอลัมน์' }] } })); assert.match(JSON.stringify(q.sent.at(-1)), /ตารางสามคอลัมน์/); assert.equal(q.batches.length, 1); assert.equal(await left(me), 83);
  const other = await person(), k = tid(); q.data = { ...OK, ctas: ['x'] }; await send(other, ord(k)); assert.equal((await start(db, env, other, { ...ord(k, 2), requestId: 'r' + k + '-2', outline: OK }) as any).ok, true); assert.equal(await left(other), 84);
});
test('O-02.1: เริ่มเลย · ตอบแล้ว · หลายแผนก: Claude ได้รู้สิ่งที่คนเลือก และคำสั่งปกติไม่มีข้อความเหล่านี้', async () => {
  const me = await person('plus', 300), id = tid(), said = () => JSON.stringify(q.sent.at(-1)); q.data = OK; await send(me, ord(id)); for (const m of q.sent) assert.doesNotMatch(JSON.stringify(m), /เลือกให้เริ่มเลย|คนตอบคำถามไปแล้ว|ส่งให้แผนก/);
  const k = tid(), qa = [{ q: 'ขนาดเท่าไร', a: '' }, { q: 'โปรอะไร', a: 'ลด 20%' }]; await start(db, env, me, { ...ord(k, 2, { task: { qa, force: true } }), requestId: 'r' + k + '-2', outline: OK }); for (const x of [/เลือกให้เริ่มเลย/, /สมมติฐานที่ใช้/, /ห้ามแต่ง/, /ขนาดเท่าไร.*ไม่ได้ตอบ/, /ลด 20%/]) assert.match(said(), x);
  q.data = { ...OK, ctas: ['x'] }; await send(me, ord(tid(), 2, { task: { qa } })); assert.match(said(), /คนตอบคำถามไปแล้ว/); assert.match(said(), /ไม่ได้ตอบ/); assert.doesNotMatch(said(), /เลือกให้เริ่มเลย/);
  q.data = OK; const n = q.sent.length; await send(me, ord(tid(), 1, { task: { mates: ['Finance', 'Marketing', 5, ''] } })); assert.equal(q.sent.length, n + 2, 'แผนและงาน'); for (const m of q.sent.slice(n)) assert.match(JSON.stringify(m), /ส่งให้แผนก Finance แล้วด้วย/);
});
test('O-02.1: เกินเพดานที่ยอมรับไม่เริ่มและไม่หัก · ไม่ส่งเพดานถูกปฏิเสธ · credits ไม่พอทั้งงานบอกก่อนเริ่ม', async () => {
  const me = await person(), id = tid(); q.data = OK; await assert.rejects(send(me, ord(id, 1, { budget: 15 })), (e: any) => e.code === 'cap' && e.extra.need === 16); await assert.rejects(send(me, ord(id, 1, { budget: undefined })), bad(400)); await assert.rejects(send(me, ord(id, 1, { deep: true })), bad(409, 'cap')); assert.equal(await left(me), 100); assert.equal(q.sent.length, 0);
  const poor = await person('plus', 15); assert.equal(((await send(poor, ord(tid()))).r as any).reason, 'credits'); assert.equal(await left(poor), 15); assert.equal(q.sent.length, 0);
  q.data = { ...OK, ctas: ['x'] }; for (const n of [1, 2, 3]) await send(me, ord(id, n)); await assert.rejects(send(me, ord(id, 4)), bad(409, 'cap')); assert.equal(await left(me), 97);
});
test('O-02.1: รันไม่สำเร็จคืนครั้งเดียว ลองใหม่จากแผนเดิมไม่เสียค่าวางแผนซ้ำ · เริ่มต่อไม่ได้บอกเหตุผล ไม่วนส่งซ้ำ', async () => {
  const me = await person(), id = tid(); q.data = OK; await send(me, ord(id)); opened(); q.result = { type: 'errored' }; const r = await Promise.all([1, 2].map(() => status(db, env, me, 'w1', 'r' + id + '-1'))); assert.ok(r.every((x) => x.state === 'failed')); assert.equal(await left(me), 99);
  q.result = { type: 'succeeded', message: answer(FILES) }; await start(db, env, me, { ...ord(id, 2), requestId: 'r' + id + '-2', outline: OK }); assert.equal(await left(me), 84);
  const k = tid(), n = q.sent.length; q.batch = 400; await send(me, ord(k)); for (let i = 0; i < 3; i++) assert.deepEqual([(await status(db, env, me, 'w1', 'r' + k + '-1')).state, (await status(db, env, me, 'w1', 'r' + k + '-1')).reason], ['failed', 'claude']); assert.equal(q.sent.length, n + 2); assert.equal(await left(me), 83);
});
test('O-02.1: คนสั่งปิดหน้าก่อนเริ่ม สมาชิกถามผลแล้วงานเริ่มในนามคนสั่งด้วยคำสั่งเดิม · คนสั่งหมดสิทธิ์แล้วไม่เริ่ม', async () => {
  const { a, b, p } = await shared(), plan = async (who: string, ws: string, id: string) => { const o = ord(id, 1, { ws, goal: { main: 'เป้าเดิม' } }), key = 'b' + id + '-1'; await db.query("select * from eco_office_take((select workspace_id from eco_space_map where owner_id = $1 and space_id = 'w1'), $2, $3, 'brief', $4, $5)", [a, key, 'b' + id, who + ':' + key, who]); await db.query("select eco_ai_begin($1,$2,(select workspace_id from eco_space_map where owner_id = $3 and space_id = 'w1'),'brief','claude-haiku-5-5',0.001)", [who + ':' + key, who, a]); await db.query("select eco_ai_end($1,true,0.001,1,1,null)", [who + ':' + key]); await db.query('update eco_ai_calls set result = $2 where id = $1', [who + ':' + key, JSON.stringify(OK)]); await db.query('update eco_office_jobs set about = $2 where request_id = $1', [who + ':' + key, JSON.stringify({ order: o })]); };
  const id = tid(); await plan(b, p, id); const [had, hb] = [await left(a), await left(b)]; const all = await Promise.all([1, 2, 3].map(() => status(db, env, a, 'w1', 'r' + id + '-1'))); assert.ok(all.every((x) => x.state === 'run' && x.by === b), JSON.stringify(all)); assert.equal(q.batches.length, 1); assert.equal(await left(a), had); assert.equal(await left(b), hb - 15); assert.match(JSON.stringify(q.sent.at(-1)), /เป้าเดิม/);
  const k = tid(); await plan(b, p, k); await db.query("update eco_party_members set role = 'view' where member_id = $1", [b]); const x = await status(db, env, a, 'w1', 'r' + k + '-1'); assert.equal(x.state, 'failed'); assert.equal(q.batches.length, 1);
});
test('O-02.1: ดูอย่างเดียวสั่งไม่ได้ คนนอกไม่เห็น ข้อมูลผิดถูกปฏิเสธ · สั่งแผนกหนึ่งไม่แตะอีกแผนก · รายตัวต้องมีตัวเดียว', async () => {
  const { a, b, p } = await shared(); await db.query("update eco_party_members set role = 'view' where member_id = $1", [b]); q.data = OK; await assert.rejects(send(b, ord(tid(), 1, { ws: p })), bad(403)); await assert.rejects(send(await person(), ord(tid(), 1, { ws: p })), bad(404)); assert.equal(q.sent.length, 0);
  await assert.rejects(send(a, ord(tid(), 1, { requestId: 'xxxxxxxx-1' })), bad(400)); await assert.rejects(send(a, ord(tid(), 1, { task: { text: ' ' } })), bad(400)); await assert.rejects(send(a, ord(tid(), 1, { agents: [] })), bad(400, 'no_agents')); await assert.rejects(send(a, ord(tid(), 1, { task: { solo: true }, agents: [...agents, { key: 'b', name: 'B' }] })), bad(400)); assert.equal(q.sent.length, 0);
  const id = tid(); await send(a, ord(id, 1, { task: { solo: true } })); assert.match(JSON.stringify(q.sent[0]), /สั่งตรงถึง นักวางแผน/); assert.equal((await one("select count(*)::int n from eco_office_jobs where account_id = $1", [a])).n, 2, 'มีแค่แผนและงานของคำสั่งนี้'); await assert.rejects(status(db, env, await person(), 'w1', 'r' + id + '-1'), bad(404));
});
test('O-02.1: Objective เป็นบริบท ไม่ใช่โจทย์ · บรีฟละเอียดถึง Claude ครบ', async () => { const me = await person(); q.data = OK; await send(me, ord(tid(), 1, { goal: { main: 'เปิดสาขาสอง', sub: 'หาลูกค้าใหม่' }, task: { adv: { format: 'ตาราง', lang: 'อังกฤษ', avoid: 'ห้ามบอกราคา', อื่น: 'ไม่รู้จัก' } } })); const m = JSON.stringify(q.sent[0].messages); for (const x of ['เปิดสาขาสอง', 'หาลูกค้าใหม่', 'รูปแบบผลงาน: ตาราง', 'ภาษา: อังกฤษ', 'ข้อห้าม: ห้ามบอกราคา']) assert.ok(m.includes(x), x); assert.ok(!m.includes('ไม่รู้จัก')); });
test('O-02.1: รวมข้อมูลสองเครื่องของงานเดียวกัน ใช้ขั้นที่ไกลกว่าโดยไม่ถามคน และงานใหม่ของสองคนอยู่ครบ', () => {
  const w = (phase: string, n = 1, x = {}) => ({ oid: 't1', room: 'r', text: 'x', phase, n, ...x }), at = { work: { t1: w('outline') } }, m = (l: any, s: any) => merge({ work: l }, { work: s }, sums(at)); for (const [l, s, want] of [['ask', 'done', 'done'], ['done', 'run', 'done'], ['off', 'fail', 'off']]) { const r = m({ t1: w(l) }, { t1: w(s) }); assert.deepEqual([r.clash.length, r.data.work.t1.phase], [0, want]); }
  const r = m({ t1: w('outline', 2) }, { t1: w('ask', 1, { a: 1 }) }); assert.equal(r.data.work.t1.n, 2); const two = m({ t1: w('outline'), t2: w('run') }, { t1: w('outline'), t3: w('run') }); assert.deepEqual([Object.keys(two.data.work).sort(), two.clash], [['t1', 't2', 't3'], []]);
});
