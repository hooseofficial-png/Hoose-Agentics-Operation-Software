// สองบัญชีใน Workspace ร่วมสั่งเทรน/สรุปลูกค้าชิ้นเดียวกันพร้อมกัน ผ่าน API ของ server ที่ build แล้ว
// ต้อง npm run build ก่อน · TEST_DATABASE_URL=... npm run e2e · ล้าง schema public ของฐานนั้น · Claude เป็นตัวจำลองในไฟล์นี้
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { verified } from '../src/account.ts';

const url = process.env.TEST_DATABASE_URL; if (!url) throw new Error('ตั้ง TEST_DATABASE_URL เป็นฐานทิ้งได้ก่อน');
const PORT = 3299, AI = 4299, base = 'http://localhost:' + PORT;
const db = new pg.Pool({ connectionString: url });
let calls = 0, app: ChildProcess, log = '';
const claude = http.createServer((q, w) => {
  let raw = ''; q.on('data', (c) => raw += c);
  q.on('end', () => {
    const send = (x: unknown) => { w.writeHead(200, { 'content-type': 'application/json' }); w.end(JSON.stringify(x)); };
    if (q.url?.includes('count_tokens')) return send({ input_tokens: 100 });
    calls++; const train = JSON.parse(raw).output_config.format.schema.properties.learned !== undefined;
    const data = train ? { learned: ['ตอบสั้น'], avoid: [] } : { summary: 'สรุป', gaps: [] };
    // หน่วงให้คำสั่งของอีกคนมาถึงระหว่างที่งานแรกยังเปิดอยู่
    setTimeout(() => send({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(data) }], usage: { input_tokens: 100, output_tokens: 20 } }), 1500);
  });
});

const call = async (cookie: string, method: string, path: string, body?: unknown) => {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: await r.json().catch(() => null) as any, cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
};
const person = async (email: string) => {
  const r = await call('', 'POST', '/api/auth/signup', { email, password: 'e2e-only-password' }); assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = (await db.query('select id from eco_users where email = $1', [email])).rows[0].id as string; await verified(db, id);
  // เทรนและสรุปเปิดเฉพาะแพ็กเกจเสียเงิน · ยังไม่มีระบบจ่ายเงิน เทสต์จึงตั้งในฐานทิ้งได้เอง
  await db.query("update eco_accounts set plan = 'plus', credits_left = 1000, plan_until = now() + interval '30 days' where id = $1", [id]);
  return { id, cookie: r.cookie };
};
const credits = async (id: string) => (await db.query('select credits_left from eco_accounts where id = $1', [id])).rows[0].credits_left as number;

before(async () => {
  await db.query('drop schema public cascade; create schema public');
  execFileSync('node', ['server/scripts/migrate.ts'], { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
  await db.query('update eco_ai_settings set enabled = true'); await db.query('update eco_auth_settings set private_mode = false');
  await new Promise<void>((ok) => claude.listen(AI, ok));
  app = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], { env: { ...process.env, DATABASE_URL: url, TOKEN_KEY: 'e2e-only-key', ANTHROPIC_API_KEY: 'e2e-not-a-key', ANTHROPIC_BASE_URL: 'http://127.0.0.1:' + AI, OWNER_EMAIL: '', RESEND_API_KEY: '' } });
  app.stdout!.on('data', (c) => log += c); app.stderr!.on('data', (c) => log += c);
  for (let i = 0; ; i++) { if ((await fetch(base + '/api/auth/options').catch(() => null))?.ok) break; if (i > 100) throw new Error('server ไม่ขึ้น\n' + log); await new Promise((r) => setTimeout(r, 200)); }
});
after(async () => { app?.kill(); claude.close(); await db.end(); });

test('เทรนและสรุปลูกค้าชิ้นเดียวกันพร้อมกันสองบัญชี: เรียก Claude ครั้งเดียว หัก credits คนเดียว', async () => {
  const a = await person('a@e2e.example'), b = await person('b@e2e.example');
  const made = await call(a.cookie, 'POST', '/api/start', { name: 'ทีมทดสอบ', kind: 'ทีม' }); assert.equal(made.status, 200, JSON.stringify(made.body));
  const ws = made.body.id as string;
  assert.equal((await call(a.cookie, 'PUT', '/api/members', { ws, role: 'edit' })).status, 200);
  const code = (await db.query('select code from eco_party')).rows[0].code as string;
  const joined = await call(b.cookie, 'POST', '/api/party/join', { code }); assert.equal(joined.status, 200, JSON.stringify(joined.body));
  const ids = { a: ws, b: joined.body.id as string };

  for (const action of ['train', 'client_sum']) {
    const item = 'item_' + action, before = { calls, a: await credits(a.id), b: await credits(b.id) };
    const order = (who: typeof a, space: string, rid: string) => call(who.cookie, 'POST', '/api/ai', { action, item, ws: space, requestId: rid, text: 'ทดสอบ', files: [{ ref: 1, name: 'โน้ต', text: 'ข้อความตัวอย่าง' }] });
    const rid = { a: randomUUID(), b: randomUUID() };
    const [ra, rb] = await Promise.all([order(a, ids.a, rid.a), order(b, ids.b, rid.b)]);
    assert.deepEqual([ra.status, rb.status].sort(), [200, 409], action + ' ' + JSON.stringify([ra.body, rb.body]));
    const aWon = ra.status === 200, lost = aWon ? rb : ra;
    assert.equal(lost.body.error, 'busy'); assert.equal(calls, before.calls + 1, 'เรียก Claude ครั้งเดียว');
    const price = (await db.query('select credits from eco_ai_actions where id = $1', [action])).rows[0].credits as number;
    assert.equal(await credits(a.id), before.a - (aWon ? price : 0)); assert.equal(await credits(b.id), before.b - (aWon ? 0 : price));
    // คนสั่งปิดแท็บไปแล้ว: ถามผลด้วยรหัสคำขอได้ และไม่เรียก Claude ซ้ำ
    const winner = aWon ? a : b, got = await call(winner.cookie, 'GET', '/api/ai?id=' + (aWon ? rid.a : rid.b));
    assert.equal(got.body.status, 'done'); assert.ok(got.body.data); assert.equal(calls, before.calls + 1);
  }
});

test('แท็บรุ่นเก่าที่ไม่ส่งรหัสชิ้นงาน ได้ 400 และไม่หัก credits', async () => {
  const c = await person('c@e2e.example'), made = await call(c.cookie, 'POST', '/api/start', { name: 'เดี่ยว' }), had = await credits(c.id), n = calls;
  for (const action of ['train', 'client_sum']) {
    const r = await call(c.cookie, 'POST', '/api/ai', { action, ws: made.body.id, requestId: randomUUID(), text: 'ทดสอบ', files: [{ ref: 1, name: 'โน้ต', text: 'x' }] });
    assert.equal(r.status, 400); assert.equal(r.body.error, 'reload');
  }
  assert.equal(await credits(c.id), had); assert.equal(calls, n);
});
