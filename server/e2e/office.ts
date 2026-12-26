// เส้นทางหลักของ Office ผ่าน API ของ server ที่ build แล้ว: สองบัญชีอนุมัติห้องเดียวกัน, ล้มเหลวและยกเลิกแล้วคืน credits, สองเครื่องแก้ชนกัน
// ต้อง npm run build ก่อน · TEST_DATABASE_URL=... npm run e2e · ล้าง schema public ของฐานนั้น · Claude และคิว Batch เป็นตัวจำลองในไฟล์นี้
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import pg from 'pg';
import { verified } from '../src/account.ts';

const url = process.env.TEST_DATABASE_URL; if (!url) throw new Error('ตั้ง TEST_DATABASE_URL เป็นฐานทิ้งได้ก่อน');
const PORT = 3297, AI = 4297, base = 'http://localhost:' + PORT;
const db = new pg.Pool({ connectionString: url });
let app: ChildProcess, log = '';

// ตัวจำลอง Claude: next = ผลของคำขอถัดไป
let next: 'ok' | 'error' | 'hold' = 'ok', asked = 0, ctas: string[] = [];
const batches = new Map<string, { custom: string; end: 'succeeded' | 'errored' | 'canceled' | null }>();
const usage = { input_tokens: 100, output_tokens: 20 };
const claude = http.createServer((q, w) => {
  let raw = ''; q.on('data', (c) => raw += c);
  q.on('end', () => {
    const send = (x: unknown, code = 200) => { w.writeHead(code, { 'content-type': 'application/json' }); w.end(typeof x === 'string' ? x : JSON.stringify(x)); };
    const path = q.url!.split('?')[0], [, , , , id, sub] = path.split('/');
    if (path === '/v1/messages/count_tokens') return send({ input_tokens: 100 });
    if (path === '/v1/messages') {
      asked++; if (next === 'error') return send({ error: { type: 'invalid_request_error' } }, 400);
      return send({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ summary: 'โครง', steps: ['ขั้นหนึ่ง'], ctas, assign: [{ key: 'writer', task: 'เขียน' }] }) }], usage });
    }
    if (path === '/v1/messages/batches' && q.method === 'POST') { const name = 'batch_' + (batches.size + 1); batches.set(name, { custom: JSON.parse(raw).requests[0].custom_id, end: next === 'hold' ? null : next === 'error' ? 'errored' : 'succeeded' }); return send({ id: name }); }
    const b = batches.get(id); if (!b) return send({}, 404);
    if (sub === 'cancel') { b.end = 'canceled'; return send({ id }); }
    if (sub === 'results') return send(JSON.stringify({ custom_id: b.custom, result: b.end === 'succeeded' ? { type: 'succeeded', message: { stop_reason: 'end_turn', usage, content: [{ type: 'text', text: JSON.stringify({ summary: 'เสร็จ', files: [{ name: 'ผลงาน', by: 'writer', text: 'เนื้อหา' }] }) }] } } : { type: b.end } }) + '\n');
    send({ id, processing_status: b.end ? 'ended' : 'in_progress', results_url: b.end ? 'ready' : null });
  });
});

const call = async (cookie: string, method: string, path: string, body?: unknown) => {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: await r.json().catch(() => null) as any, cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
};
type Who = { id: string; email: string; cookie: string; ws: string };
const person = async (name: string): Promise<Who> => {
  const email = name + '@office.e2e.example', r = await call('', 'POST', '/api/auth/signup', { email, password: 'e2e-only-password' }); assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = (await db.query('select id from eco_users where email = $1', [email])).rows[0].id as string; await verified(db, id);
  await db.query("update eco_accounts set plan = 'plus', credits_left = 1000, plan_until = now() + interval '30 days' where id = $1", [id]);
  return { id, email, cookie: r.cookie, ws: '' };
};
const credits = async (p: Who) => (await db.query('select credits_left from eco_accounts where id = $1', [p.id])).rows[0].credits_left as number;
const price = async (action: string) => (await db.query('select credits from eco_ai_actions where id = $1', [action])).rows[0].credits as number;

let a: Who, b: Who, viewer: Who;
const room = { name: 'การตลาด' }, agents = [{ key: 'writer', name: 'นักเขียน', duty: 'เขียน' }];
const outline = { summary: 'โครง', steps: ['ขั้นหนึ่ง'], assign: [{ key: 'writer', task: 'เขียน' }] };
const approve = (who: Who, requestId: string) => call(who.cookie, 'POST', '/api/office/run', { ws: who.ws, requestId, objective: 'ออกแคมเปญ', room, agents, outline });
const status = (who: Who, id: string) => call(who.cookie, 'GET', '/api/office/status?ws=' + encodeURIComponent(who.ws) + '&id=' + id);

async function invite(owner: Who, who: Who, role: 'edit' | 'view') {
  const link = await call(owner.cookie, 'PUT', '/api/members', { ws: owner.ws, role }); assert.equal(link.status, 200, JSON.stringify(link.body));
  const code = (await db.query('select code from eco_party')).rows[0].code as string;
  const joined = await call(who.cookie, 'POST', '/api/party/join', { code }); assert.equal(joined.status, 200, JSON.stringify(joined.body));
  who.ws = joined.body.id;
}

before(async () => {
  await db.query('drop schema public cascade; create schema public');
  execFileSync('node', ['server/scripts/migrate.ts'], { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
  await db.query('update eco_ai_settings set enabled = true'); await db.query('update eco_auth_settings set private_mode = false');
  await new Promise<void>((ok) => claude.listen(AI, ok));
  app = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], { env: { ...process.env, DATABASE_URL: url, TOKEN_KEY: 'e2e-only-key-not-used-anywhere-else', ANTHROPIC_API_KEY: 'e2e-not-a-key', ANTHROPIC_BASE_URL: 'http://127.0.0.1:' + AI, OWNER_EMAIL: '', RESEND_API_KEY: '' } });
  app.stdout!.on('data', (c) => log += c); app.stderr!.on('data', (c) => log += c);
  for (let i = 0; ; i++) { if ((await fetch(base + '/api/auth/options').catch(() => null))?.ok) break; if (i > 100) throw new Error('server ไม่ขึ้น\n' + log); await new Promise((r) => setTimeout(r, 200)); }
  a = await person('a'); b = await person('b'); viewer = await person('v');
  const made = await call(a.cookie, 'POST', '/api/start', { name: 'ทีมออฟฟิศ', kind: 'ทีม' }); assert.equal(made.status, 200); a.ws = made.body.id;
  await invite(a, b, 'edit'); await invite(a, viewer, 'view');
});
after(async () => { app?.kill(); claude.close(); await db.end(); });

test('สองบัญชีอนุมัติห้องเดียวกันพร้อมกัน: งานเดียว หักคนเดียว ทั้งคู่ได้ผล และผลยังอยู่หลังเข้าสู่ระบบใหม่', async () => {
  next = 'ok'; const had = { a: await credits(a), b: await credits(b) }, n = batches.size, cost = await price('run');
  const [ra, rb] = await Promise.all([approve(a, 'obj1-room1-1'), approve(b, 'obj1-room1-1')]);
  assert.deepEqual([ra.status, rb.status], [202, 202], JSON.stringify([ra.body, rb.body]));
  assert.deepEqual([ra.body.joined, rb.body.joined].sort(), [false, true]);
  assert.equal(batches.size, n + 1, 'ส่งเข้าคิวครั้งเดียว');
  assert.equal((had.a - await credits(a)) + (had.b - await credits(b)), cost, 'หัก credits ครั้งเดียว');
  for (const who of [a, b, viewer]) { const s = await status(who, 'obj1-room1-1'); assert.equal(s.body.state, 'done', JSON.stringify(s.body)); assert.equal(s.body.data.files[0].text, 'เนื้อหา'); }
  assert.equal((await db.query('select count(*)::int as n from eco_outcomes')).rows[0].n, 1, 'เก็บผลงานครั้งเดียว');
  const again = await call('', 'POST', '/api/auth/login', { email: a.email, password: 'e2e-only-password' }); assert.equal(again.status, 200);
  assert.equal((await status({ ...a, cookie: again.cookie }, 'obj1-room1-1')).body.state, 'done');
});

test('สมาชิกแบบดูอย่างเดียวสั่งงานไม่ได้ และคนนอกไม่เห็นงาน', async () => {
  const had = await credits(viewer), n = batches.size, r = await approve(viewer, 'obj2-room1-1');
  assert.equal(r.status, 403, JSON.stringify(r.body)); assert.equal(batches.size, n); assert.equal(await credits(viewer), had);
  const out = await person('x'); out.ws = b.ws;
  assert.equal((await status(out, 'obj1-room1-1')).status, 404);
});

test('คิวตอบว่าล้มเหลว: คืน credits และสั่งครั้งถัดไปได้', async () => {
  next = 'error'; const had = await credits(a);
  assert.equal((await approve(a, 'obj3-room1-1')).status, 202);
  const s = await status(a, 'obj3-room1-1'); assert.equal(s.body.state, 'failed', JSON.stringify(s.body)); assert.ok(s.body.say);
  assert.equal(await credits(a), had);
  next = 'ok'; assert.equal((await approve(a, 'obj3-room1-2')).status, 202);
  assert.equal((await status(a, 'obj3-room1-2')).body.state, 'done'); assert.equal(await credits(a), had - await price('run'));
});

test('ยกเลิกงานในคิว: สมาชิกคนอื่นยกเลิกไม่ได้ คนสั่งยกเลิกแล้วได้ credits คืน', async () => {
  next = 'hold'; const had = await credits(b);
  assert.equal((await approve(b, 'obj4-room1-1')).status, 202);
  assert.equal((await status(a, 'obj4-room1-1')).body.state, 'run');
  const stranger = await call(viewer.cookie, 'POST', '/api/office/cancel', { ws: viewer.ws, requestId: 'obj4-room1-1' }); assert.equal(stranger.status, 403);
  const c = await call(b.cookie, 'POST', '/api/office/cancel', { ws: b.ws, requestId: 'obj4-room1-1' }); assert.equal(c.status, 200, JSON.stringify(c.body));
  assert.equal((await status(b, 'obj4-room1-1')).body.state, 'cancelled'); assert.equal(await credits(b), had);
});

test('วางโครงไม่สำเร็จ: ไม่หัก credits และปล่อยห้องให้กดใหม่ได้', async () => {
  const brief = (who: Who, requestId: string) => call(who.cookie, 'POST', '/api/office/brief', { ws: who.ws, requestId, objective: 'ออกแคมเปญ', room, agents });
  next = 'error'; const had = await credits(a), bad = await brief(a, 'obj5-room1-1');
  assert.equal(bad.status, 502, JSON.stringify(bad.body)); assert.ok(bad.body.say); assert.equal(await credits(a), had);
  next = 'ok'; const good = await brief(b, 'obj5-room1-2'); assert.equal(good.status, 200, JSON.stringify(good.body)); assert.equal(good.body.joined, false); assert.equal(good.body.data.steps[0], 'ขั้นหนึ่ง');
});

test('credits ไม่พอ: ได้ 402 และคนอื่นในทีมสั่งห้องนั้นต่อได้', async () => {
  next = 'ok'; await db.query('update eco_accounts set credits_left = 0 where id = $1', [a.id]);
  const n = batches.size, poor = await approve(a, 'obj6-room1-1'); assert.equal(poor.status, 402, JSON.stringify(poor.body)); assert.equal(batches.size, n);
  const other = await approve(b, 'obj6-room1-1'); assert.equal(other.status, 202); assert.equal(other.body.joined, false);
  await db.query('update eco_accounts set credits_left = 1000 where id = $1', [a.id]);
});

test('สองเครื่องแก้ Workspace เดียวกันจากรุ่นเดียวกัน: เครื่องที่สองได้ของล่าสุดกลับ ไม่เขียนทับ', async () => {
  const read = async (who: Who) => { const s = (await call(who.cookie, 'GET', '/api/state')).body; const mine = s.data?.spaces?.[who.ws]; return mine ? { data: mine, ver: s.vers[who.ws] as number } : s.shared.find((x: any) => x.id === who.ws) as { data: any; ver: number }; };
  const write = (who: Who, from: { data: any; ver: number }, note: string) => call(who.cookie, 'PUT', '/api/state', { spaces: { [who.ws]: { base: from.ver, data: { ...from.data, note } } } });
  const seen = await read(a), seenB = await read(b);
  const first = await write(a, seen, 'จาก A'); assert.equal(first.status, 200); assert.deepEqual(first.body.conflicts, []);
  const second = await write(b, seenB, 'จาก B'); assert.equal(second.status, 200);
  assert.equal(second.body.conflicts.length, 1, JSON.stringify(second.body)); assert.equal(second.body.conflicts[0].data.note, 'จาก A');
  assert.equal((await read(a)).data.note, 'จาก A'); assert.equal((await read(b)).data.note, 'จาก A');
  const retry = await write(b, await read(b), 'จาก B รวมแล้ว'); assert.deepEqual(retry.body.conflicts, []);
  assert.equal((await read(a)).data.note, 'จาก B รวมแล้ว');
  const look = await write(viewer, await read(viewer), 'จากคนดู'); assert.equal(look.body.conflicts[0].view, true);
  assert.equal((await read(a)).data.note, 'จาก B รวมแล้ว');
});

// ---- O-02.1: สั่งงาน
const order = (who: Who, id: string, n = 1, more: any = {}) => call(who.cookie, 'POST', '/api/office/task', { ws: who.ws, requestId: 'b' + id + '-' + n, room, agents, budget: 18, ...more, task: { text: 'เขียนโพสต์', ...more.task } });
test('ตั้ง Objective: บันทึกได้ ไม่เรียก Claude ไม่หัก credits ไม่มีงานเกิด', async () => {
  const n = asked, had = await credits(a), jobs = async () => (await db.query('select count(*)::int n from eco_office_jobs')).rows[0].n, j = await jobs(), s = (await call(a.cookie, 'GET', '/api/state')).body, mine = s.data.spaces[a.ws];
  const w = await call(a.cookie, 'PUT', '/api/state', { spaces: { [a.ws]: { base: s.vers[a.ws], data: { ...mine, office: { ...mine.office, obj: { id: 'o1', text: 'เปิดสาขา', subs: { mkt: 'หาลูกค้า' } } } } } } }); assert.deepEqual([w.status, w.body.conflicts], [200, []]);
  assert.equal((await call(a.cookie, 'GET', '/api/state')).body.data.spaces[a.ws].office.obj.text, 'เปิดสาขา'); assert.deepEqual([asked, await credits(a), await jobs()], [n, had, j]);
});
test('สั่งงาน: ข้อมูลพอเริ่มเอง ได้ผลงาน ส่งซ้ำและถามซ้ำไม่หักเพิ่ม · สองแผนกแยกกัน', async () => {
  next = 'ok'; ctas = []; const had = await credits(a), n = batches.size, r = await Promise.all([order(a, 'tone0'), order(a, 'tone0')]); assert.deepEqual(r.map((x) => x.status).sort(), [200, 202], JSON.stringify(r)); assert.equal(batches.size, n + 1);
  for (const who of [a, b, viewer]) assert.equal((await status(who, 'rtone0-1')).body.data.files[0].text, 'เนื้อหา'); assert.equal((await status(a, 'rtone1-1')).status, 404, 'อีกแผนกไม่เริ่ม'); assert.equal(await credits(a), had - 16); assert.equal((await order(a, 'tone0')).status, 202); assert.equal(await credits(a), had - 16);
});
test('สั่งงานไม่ชัด: ถามก่อน ตอบแล้วเริ่ม · ผู้ดูสั่งไม่ได้ คนนอกไม่เห็น เกินเพดานหยุด', async () => {
  ctas = ['ส่งเป็นรูปแบบไหน']; const had = await credits(a), n = batches.size, q = await order(a, 'tasks'); assert.deepEqual(q.body.data.ctas, ctas); assert.equal(batches.size, n); assert.equal((await status(a, 'rtasks-1')).status, 404); assert.equal(await credits(a), had - 1);
  ctas = []; assert.equal((await order(a, 'tasks', 2, { task: { qa: [{ q: 'ส่งเป็นรูปแบบไหน', a: 'ตาราง' }] } })).status, 200); assert.equal((await status(a, 'rtasks-2')).body.state, 'done'); assert.equal(await credits(a), had - 17);
  const v = await order(viewer, 'tview'); assert.equal(v.status, 403); const out = await person('y'); out.ws = b.ws; assert.equal((await order(out, 'toutside')).status, 404); assert.equal((await status(out, 'rtasks-2')).status, 404);
  const cap = await order(a, 'tcapped', 1, { budget: 10 }); assert.deepEqual([cap.status, cap.body.error, cap.body.need], [409, 'cap', 16]); assert.ok(cap.body.say); assert.equal(await credits(a), had - 17);
  assert.equal((await call('', 'POST', '/api/office/task', {})).status, 401); assert.equal((await fetch(base + '/api/office/task', { method: 'POST', headers: { cookie: a.cookie, origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{}' })).status, 403);
});
