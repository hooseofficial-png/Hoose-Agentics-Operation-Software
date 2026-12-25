// เส้นทางหลักของผู้ใช้ใหม่ และการกันข้อมูลข้ามบัญชี ผ่าน API ของ server ที่ build แล้ว
// ต้อง npm run build ก่อน · TEST_DATABASE_URL=... npm run e2e · ล้าง schema public ของฐานนั้น · Claude และอีเมลเป็นตัวจำลองในไฟล์นี้
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import pg from 'pg';

const url = process.env.TEST_DATABASE_URL; if (!url) throw new Error('ตั้ง TEST_DATABASE_URL เป็นฐานทิ้งได้ก่อน');
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) throw new Error('ชุดนี้ล้าง schema public จึงรันได้เฉพาะฐานในเครื่อง');
const PORT = 3296, AI = 4296, base = 'http://localhost:' + PORT;
const db = new pg.Pool({ connectionString: url });
let app: ChildProcess, log = '';

let next: 'ok' | 'error' | 'slow' = 'ok', asked = 0;
const mails: { to: string; html: string }[] = [], batches = new Map<string, string>(), usage = { input_tokens: 100, output_tokens: 20 };
const answer = { name: 'ข้อเสนอลูกค้า', client: '', summary: 'โครง', steps: ['ขั้นหนึ่ง'], assign: [{ key: 'writer', task: 'เขียน' }], sections: [{ title: 'บทนำ', points: ['ข้อหนึ่ง'], who: '', ref: 0 }], missing: [] };
const fake = http.createServer((q, w) => {
  let raw = ''; q.on('data', (c) => raw += c);
  q.on('end', () => {
    const send = (x: unknown, code = 200) => { w.writeHead(code, { 'content-type': 'application/json' }); w.end(typeof x === 'string' ? x : JSON.stringify(x)); };
    const path = q.url!.split('?')[0], [, , , , id, sub] = path.split('/');
    if (path === '/emails') { const m = JSON.parse(raw); mails.push({ to: [m.to].flat()[0], html: m.html ?? m.text ?? '' }); return send({ id: 'mail' }); }
    if (path === '/v1/messages/count_tokens') return send({ input_tokens: 100 });
    if (path === '/v1/messages') {
      asked++; if (next === 'error') return send({ error: { type: 'api_error' } }, 500);
      const ok = () => send({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(answer) }], usage });
      return next === 'slow' ? void setTimeout(ok, 1500) : ok();
    }
    if (path === '/v1/messages/batches' && q.method === 'POST') { const name = 'batch_' + (batches.size + 1); batches.set(name, JSON.parse(raw).requests[0].custom_id); return send({ id: name }); }
    if (!batches.has(id)) return send({}, 404);
    if (sub === 'results') return send(JSON.stringify({ custom_id: batches.get(id), result: { type: 'succeeded', message: { stop_reason: 'end_turn', usage, content: [{ type: 'text', text: JSON.stringify({ summary: 'เสร็จ', files: [{ name: 'ผลงาน', by: 'writer', text: 'เนื้อหาผลงานจริง' }] }) }] } } }) + '\n');
    send({ id, processing_status: 'ended', results_url: 'ready' });
  });
});

const call = async (cookie: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const raw = Buffer.isBuffer(body) ? body : body === undefined ? undefined : JSON.stringify(body);
  const r = await fetch(base + path, { method, redirect: 'manual', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...headers }, ...(raw ? { body: raw as BodyInit } : {}) });
  const text = await r.text(); let json: any = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, body: json, text, cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
};
type Who = { id: string; email: string; cookie: string; ws: string };
const PASS = 'e2e-only-password';
// สมัครและยืนยันอีเมลจริงตามลิงก์ที่ส่งออกไป
async function person(name: string): Promise<Who> {
  const email = name + '@journey.e2e.example', r = await call('', 'POST', '/api/auth/signup', { email, password: PASS }); assert.equal(r.status, 201, r.text); assert.equal(r.body.mailed, true);
  const token = mails.findLast((m) => m.to === email)!.html.match(/#([\w-]{20,})/)![1];
  const v = await call('', 'POST', '/api/auth/verify', { token }); assert.equal(v.status, 200, v.text);
  assert.equal((await call('', 'POST', '/api/auth/verify', { token })).status, 410, 'ลิงก์ยืนยันใช้ได้ครั้งเดียว');
  return { id: (await db.query('select id from eco_users where email = $1', [email])).rows[0].id, email, cookie: r.cookie, ws: '' };
}
const credits = async (p: Who) => (await db.query('select credits_left from eco_accounts where id = $1', [p.id])).rows[0].credits_left as number;
const price = async (action: string) => (await db.query('select credits from eco_ai_actions where id = $1', [action])).rows[0].credits as number;
const workspace = async (p: Who, name: string) => { const r = await call(p.cookie, 'POST', '/api/start', { name, kind: 'ทีม' }); assert.equal(r.status, 200, r.text); p.ws = r.body.id; };
const state = async (p: Who) => (await call(p.cookie, 'GET', '/api/state')).body;
const plus = (p: Who) => db.query("update eco_accounts set plan = 'plus', credits_left = 1000, plan_until = now() + interval '30 days' where id = $1", [p.id]);

before(async () => {
  await db.query('drop schema public cascade; create schema public');
  execFileSync('node', ['server/scripts/migrate.ts'], { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
  await db.query('update eco_ai_settings set enabled = true'); await db.query('update eco_auth_settings set private_mode = false');
  await new Promise<void>((ok) => fake.listen(AI, ok));
  const mock = 'http://127.0.0.1:' + AI;
  app = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], { env: { ...process.env, DATABASE_URL: url, TOKEN_KEY: 'e2e-only-key-not-used-anywhere-else', ANTHROPIC_API_KEY: 'e2e-not-a-key', ANTHROPIC_BASE_URL: mock, RESEND_API_KEY: 'e2e-not-a-key', MAIL_FROM: 'test@journey.e2e.example', RESEND_BASE_URL: mock, OWNER_EMAIL: '' } });
  app.stdout!.on('data', (c) => log += c); app.stderr!.on('data', (c) => log += c);
  for (let i = 0; ; i++) { if ((await fetch(base + '/api/auth/options').catch(() => null))?.ok) break; if (i > 100) throw new Error('server ไม่ขึ้น\n' + log); await new Promise((r) => setTimeout(r, 200)); }
});
after(async () => { app?.kill(); fake.close(); await db.end(); });

let a: Who, stranger: Who, file = '', source = '', hookPath = '';
const room = { name: 'การตลาด' }, agents = [{ key: 'writer', name: 'นักเขียน', duty: 'เขียน' }];

test('เส้นทางหลัก: สมัคร ยืนยัน สร้าง Workspace จัดทีม วางโครง อนุมัติ รับผลงาน เปิดซ้ำหลังเข้าใหม่โดยไม่เรียก AI', async () => {
  a = await person('a'); assert.equal(await credits(a), 100, 'credits ฟรีหลังยืนยัน');
  await workspace(a, 'บริษัททดสอบ'); await plus(a);
  let s = await state(a); assert.ok(s.data.spaces[a.ws]);
  const org = { id: 'o1', name: 'องค์กร', nodes: [{ id: 'n1', name: 'การตลาด', text: 'ทำแคมเปญ' }], links: [] };
  const put = await call(a.cookie, 'PUT', '/api/state', { spaces: { [a.ws]: { base: s.vers[a.ws], data: { ...s.data.spaces[a.ws], org, hired: { writer: true } } } } });
  assert.equal(put.status, 200, put.text); assert.deepEqual(put.body.conflicts, []);
  s = await state(a); assert.equal(s.data.spaces[a.ws].org.nodes[0].name, 'การตลาด'); assert.equal(s.data.spaces[a.ws].hired.writer, true);

  const brief = await call(a.cookie, 'POST', '/api/office/brief', { ws: a.ws, requestId: 'brief-goal-room-1', objective: 'ออกแคมเปญ', room, agents });
  assert.equal(brief.status, 200, brief.text); assert.ok(await credits(a) < 1000);
  const afterBrief = await credits(a);
  const run = await call(a.cookie, 'POST', '/api/office/run', { ws: a.ws, requestId: 'run-goal-room-1', objective: 'ออกแคมเปญ', room, agents, outline: brief.body.data });
  assert.equal(run.status, 202, run.text); assert.equal(await credits(a), afterBrief - await price('run'));
  const done = await call(a.cookie, 'GET', '/api/office/status?ws=' + a.ws + '&id=run-goal-room-1');
  assert.equal(done.body.state, 'done', done.text); assert.equal(done.body.data.files[0].text, 'เนื้อหาผลงานจริง');

  const had = await credits(a), calls = asked, jobs = batches.size;
  const login = await call('', 'POST', '/api/auth/login', { email: a.email, password: PASS }); assert.equal(login.status, 200, login.text); a.cookie = login.cookie;
  const asset = (await db.query('select asset_id from eco_outcomes')).rows[0].asset_id as string;
  const list = await call(a.cookie, 'GET', '/api/outcomes?ws=' + a.ws + '&asset=' + asset); assert.equal(list.status, 200, list.text); assert.equal(list.body.rounds?.length ?? list.body.length, 1, list.text);
  const one = await call(a.cookie, 'GET', '/api/outcomes?ws=' + a.ws + '&asset=' + asset + '&round=1'); assert.equal(one.status, 200, one.text); assert.ok(one.text.includes('เนื้อหาผลงานจริง'));
  // F-01: ส่งออกจาก server ที่ build แล้ว (ฟอนต์และ pdfkit ต้องติดไปด้วย)
  const file = (q: string, cookie = a.cookie) => call(cookie, 'GET', '/api/outcomes/file?ws=' + a.ws + '&asset=' + asset + q);
  const made = await file('&round=1&as=pdf'); assert.equal(made.status, 200, made.text.slice(0, 200)); assert.ok(made.text.startsWith('%PDF-')); const deck = await file('&round=1&as=pptx'); assert.equal(deck.status, 200); assert.ok(deck.text.startsWith('PK'));
  assert.equal((await file('&round=1&as=docx')).status, 400); assert.equal((await file('&round=9&as=pdf')).status, 404); assert.equal((await file('&round=1&as=pdf', '')).status, 401);
  assert.equal(await credits(a), had); assert.equal(asked, calls); assert.equal(batches.size, jobs);
});

test('คำขอ AI เดิมกดซ้ำพร้อมกัน เรียก Claude และหัก credits ครั้งเดียว · ล้มเหลวคืนครั้งเดียว · รับคำตอบภายหลังได้', async () => {
  next = 'slow'; const had = await credits(a), n = asked, body = { ws: a.ws, action: 'deliver', requestId: 'same-request-0001', text: 'ทำข้อเสนอ', asset: { id: 'deck1', kind: 'deck', name: 'ข้อเสนอ', parts: [] } };
  const all = await Promise.all(Array.from({ length: 5 }, () => call(a.cookie, 'POST', '/api/ai', body)));
  assert.equal(all.filter((r) => r.status === 200).length, 1, all.map((r) => r.status + ' ' + r.text.slice(0, 80)).join('\n'));
  assert.ok(all.every((r) => [200, 409].includes(r.status)), all.map((r) => r.status).join()); assert.equal(asked, n + 1); assert.equal(await credits(a), had - await price('deliver'));
  next = 'ok'; const got = await call(a.cookie, 'GET', '/api/ai?id=same-request-0001'); assert.equal(got.body.status, 'done', got.text); assert.equal(got.body.data.sections[0].title, 'บทนำ');
  next = 'error'; const left = await credits(a), bad = await call(a.cookie, 'POST', '/api/ai', { ...body, requestId: 'fail-request-0001' });
  assert.equal(bad.status, 502, bad.text); assert.equal(await credits(a), left);
  await call(a.cookie, 'POST', '/api/ai', { ...body, requestId: 'fail-request-0001' }); assert.equal(await credits(a), left, 'ส่งคำขอที่ล้มเหลวซ้ำไม่คืนหรือหักเพิ่ม');
  next = 'ok'; await db.query('update eco_accounts set credits_left = 1 where id = $1', [a.id]);
  const poor = await call(a.cookie, 'POST', '/api/ai', { ...body, requestId: 'poor-request-0001' }); assert.equal(poor.status, 402, poor.text); assert.equal(await credits(a), 1); await plus(a);
});

test('บัญชีอื่นใช้รหัส Workspace ไฟล์ งาน ผลงาน และแหล่งข้อมูลของคนอื่นไม่ได้สักเส้นทาง', async () => {
  const up = await call(a.cookie, 'POST', '/api/files?ws=' + a.ws + '&name=secret.txt', Buffer.from('ความลับของบริษัท A'), { 'content-type': 'application/octet-stream' });
  assert.ok([200, 201].includes(up.status), up.text); file = up.body.id;
  const src = await call(a.cookie, 'POST', '/api/sources', { ws: a.ws, kind: 'webhook', app: 'n8n', name: 'ของ A' }); assert.equal(src.status, 200, src.text); source = src.body.id;
  const token = (await db.query('select token from eco_sources where id = $1', [source])).rows[0].token; hookPath = '/api/hook/' + token;
  assert.equal((await call('', 'POST', hookPath, { title: 'ข้อมูลลับ A' })).status, 200);
  stranger = await person('x'); await workspace(stranger, 'ของ X'); await plus(stranger);
  const asset = (await db.query("select asset_id from eco_outcomes where kind = 'template'")).rows[0].asset_id as string, w = a.ws, before = await credits(stranger), n = asked;
  const tries: [string, string, unknown?][] = [
    ['GET', '/api/outcomes?ws=' + w + '&asset=' + asset], ['GET', '/api/outcomes?ws=' + w + '&asset=' + asset + '&round=1'], ['GET', '/api/outcomes/file?ws=' + w + '&asset=' + asset + '&as=pdf&round=1'], ['GET', '/api/outcomes/file?ws=' + w + '&asset=' + asset + '&as=pptx'], ['DELETE', '/api/outcomes?ws=' + w + '&asset=' + asset],
    ['GET', '/api/office/status?ws=' + w + '&id=run-goal-room-1'], ['POST', '/api/office/cancel', { ws: w, requestId: 'run-goal-room-1' }],
    ['POST', '/api/office/brief', { ws: w, requestId: 'steal-room-1', objective: 'x', room, agents }],
    ['GET', '/api/files?ws=' + w], ['GET', '/api/files/' + file], ['DELETE', '/api/files/' + file],
    ['GET', '/api/sources?ws=' + w], ['POST', '/api/sources/' + source, {}], ['PATCH', '/api/sources/' + source, { access: 'edit' }], ['DELETE', '/api/sources/' + source],
    ['GET', '/api/clients?ws=' + w], ['POST', '/api/clients', { ws: w, name: 'แอบเพิ่ม' }],
    ['GET', '/api/members?ws=' + w], ['PUT', '/api/members', { ws: w, role: 'edit' }], ['POST', '/api/members', { ws: w, page: 'Main' }],
    ['GET', '/api/guard?ws=' + w], ['POST', '/api/guard', { ws: w, do: 'set', pin: '0123' }],
    ['GET', '/api/live?ws=' + w], ['GET', '/api/problems?ws=' + w], ['GET', '/api/pilot?ws=' + w],
    ['POST', '/api/subs/hook', { ws: w }],
    ['POST', '/api/ai', { ws: w, action: 'ask', requestId: 'steal-request-001', text: 'ขอข้อมูล' }],
    ['POST', '/api/ai', { ws: stranger.ws, action: 'deliver_ref', requestId: 'steal-request-002', text: 'อ่านไฟล์', files: [{ id: file, ref: 1 }] }],
    ['GET', '/api/ai?id=same-request-0001'],
  ];
  const leaks: string[] = [];
  for (const [method, path, body] of tries) {
    const r = await call(stranger.cookie, method, path, body);
    // รายการของตัวเองที่ว่างถือว่าไม่รั่ว แต่ต้องไม่มีข้อมูลของ A
    const empty = r.status === 200 && !/ความลับ|ข้อมูลลับ|ของ A|บริษัททดสอบ|เนื้อหาผลงานจริง|บทนำ|secret\.txt/.test(r.text);
    if (![400, 403, 404].includes(r.status) && !empty) leaks.push(method + ' ' + path + ' → ' + r.status + ' ' + r.text.slice(0, 160));
    if (empty) console.log('# 200 ว่าง:', method, path.replace(w, '<ws>'), r.text.slice(0, 120));
  }
  assert.deepEqual(leaks, []);
  assert.equal(await credits(stranger), before); assert.equal(asked, n);
  assert.equal((await db.query('select count(*)::int n from eco_files where id = $1', [file])).rows[0].n, 1);
  assert.equal((await db.query('select access from eco_sources where id = $1', [source])).rows[0].access, 'view');
  assert.ok((await state(stranger)).data.spaces[a.ws] === undefined);
  // ยังไม่เข้าสู่ระบบ: ทุกเส้นทางได้ 401
  for (const [method, path, body] of tries) { const r = await call('', method, path, body); assert.equal(r.status, 401, method + ' ' + path + ' → ' + r.status); }
});

test('สมาชิกที่ถูกเอาออกเสียสิทธิ์ทันทีด้วย session เดิม และลิงก์เชิญเดิมใช้กลับมาไม่ได้', async () => {
  const b = await person('b'), link = await call(a.cookie, 'PUT', '/api/members', { ws: a.ws, role: 'edit' }); assert.equal(link.status, 200, link.text);
  const code = link.body.link.code, joined = await call(b.cookie, 'POST', '/api/party/join', { code }); assert.equal(joined.status, 200, joined.text); const p = joined.body.id;
  assert.equal((await call(b.cookie, 'GET', '/api/files/' + file)).status, 200);
  const member = (await call(a.cookie, 'GET', '/api/members?ws=' + a.ws)).body.members.find((m: any) => m.role === 'edit').id;
  assert.equal((await call(a.cookie, 'DELETE', '/api/members?ws=' + a.ws + '&member=' + member)).status, 200);
  for (const path of ['/api/files/' + file, '/api/files?ws=' + p, '/api/clients?ws=' + p, '/api/office/status?ws=' + p + '&id=run-goal-room-1', '/api/live?ws=' + p]) assert.ok([403, 404].includes((await call(b.cookie, 'GET', path)).status), path);
  assert.equal((await state(b)).shared.length, 0);
  const write = await call(b.cookie, 'PUT', '/api/state', { spaces: { [p]: { base: 1, data: { note: 'หลังถูกเอาออก' } } } }); assert.equal(write.body.conflicts[0].gone, true, write.text);
  assert.equal((await call(b.cookie, 'POST', '/api/party/join', { code })).status, 404);
});

test('BUG-007: ข้อมูลที่มีอักขระ NUL และรหัสผิดรูปไม่ทำให้ server ตอบ 500', async () => {
  assert.equal((await call('', 'POST', hookPath, { title: 'a\u0000b', note: '\u0000' })).status, 200);
  const bill = (await call(a.cookie, 'POST', '/api/subs/hook', { ws: a.ws })).body.path;
  assert.equal((await call('', 'POST', bill, { app: 'x', amount: 1, currency: 'THB', ref: 'a\u0000' })).status, 200);
  assert.equal((await call(a.cookie, 'DELETE', '/api/sources/' + '-'.repeat(36))).status, 404);
});

test('BUG-008: Webhook ส่งเหตุการณ์เดิมซ้ำเก็บแถวเดียว ข้อความที่ไม่มีรหัสเก็บทุกครั้ง', async () => {
  const count = async () => (await db.query('select count(*)::int n from eco_source_items where source_id = $1', [source])).rows[0].n, n = await count(), send = (b: unknown) => call('', 'POST', hookPath, b);
  const twice = await Promise.all([send({ id: 'order-9', status: 'new' }), send({ id: 'order-9', status: 'new' })]); assert.deepEqual(twice.map((r) => r.status), [200, 200]); assert.equal(await count(), n + 1);
  await send({ id: 'order-9', status: 'paid' }); assert.equal(await count(), n + 2);
  await send({ title: 'สวัสดี' }); await send({ title: 'สวัสดี' }); assert.equal(await count(), n + 4);
});

test('ออกจากระบบแล้ว session เดิมใช้ไม่ได้ · ตั้งรหัสใหม่แล้วทุกเครื่องหลุด', async () => {
  const c = await person('c'), two = await call('', 'POST', '/api/auth/login', { email: c.email, password: PASS }); assert.equal(two.status, 200);
  await call(c.cookie, 'POST', '/api/auth/logout'); assert.equal((await call(c.cookie, 'GET', '/api/state')).status, 401); assert.equal((await call(two.cookie, 'GET', '/api/state')).status, 200);
  const sent = mails.length; assert.equal((await call('', 'POST', '/api/auth/forgot', { email: c.email })).status, 200);
  for (let i = 0; mails.length === sent && i < 50; i++) await new Promise((r) => setTimeout(r, 100));
  assert.equal(mails.length, sent + 1, 'ส่งอีเมลตั้งรหัสใหม่');
  const token = mails.at(-1)!.html.match(/#([\w-]{20,})/)![1];
  const done = await call('', 'POST', '/api/auth/reset', { token, password: 'e2e-new-password-2' }); assert.equal(done.status, 200, done.text);
  assert.equal((await call(two.cookie, 'GET', '/api/state')).status, 401);
  assert.equal((await call('', 'POST', '/api/auth/login', { email: c.email, password: PASS })).status, 401);
  assert.equal((await call('', 'POST', '/api/auth/login', { email: c.email, password: 'e2e-new-password-2' })).status, 200);
});
