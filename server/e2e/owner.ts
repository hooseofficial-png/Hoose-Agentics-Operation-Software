// Q-03: เปลี่ยนรายชื่อ OWNER_EMAIL จาก A → B → ว่าง แล้วเปิด server ใหม่ โดยคง session เดิม
// ต้อง npm run build ก่อน · TEST_DATABASE_URL=... npm run e2e · ล้าง schema public ของฐานนั้น · Claude และค่า OAuth Gmail เป็นของจำลอง
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { verified } from '../src/account.ts';

const url = process.env.TEST_DATABASE_URL; if (!url) throw new Error('ตั้ง TEST_DATABASE_URL เป็นฐานทิ้งได้ก่อน');
const PORT = 3298, AI = 4298, base = 'http://localhost:' + PORT;
const A = 'owner-a@e2e.example', B = 'owner-b@e2e.example';
const db = new pg.Pool({ connectionString: url });
let calls = 0, app: ChildProcess | undefined, log = '';
const claude = http.createServer((q, w) => {
  q.resume(); q.on('end', () => {
    const send = (x: unknown) => { w.writeHead(200, { 'content-type': 'application/json' }); w.end(JSON.stringify(x)); };
    if (q.url?.includes('count_tokens')) return send({ input_tokens: 100 });
    if (q.url?.includes('/models/')) return send({ id: 'm' });
    calls++; send({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{"answer":"ตอบ"}' }], usage: { input_tokens: 100, output_tokens: 20 } });
  });
});

const stop = () => new Promise<void>((ok) => { if (!app || app.exitCode !== null) return ok(); app.once('exit', () => ok()); app.kill(); });
// เหมือน deploy รอบใหม่หลังแก้ตัวแปร: ฐานและ cookie เดิม รายชื่อใหม่
async function deploy(owners: string) {
  await stop();
  app = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], { env: { ...process.env, DATABASE_URL: url, TOKEN_KEY: 'e2e-only-key-not-used-anywhere-else', ANTHROPIC_API_KEY: 'e2e-not-a-key', ANTHROPIC_BASE_URL: 'http://127.0.0.1:' + AI, OWNER_EMAIL: owners, RESEND_API_KEY: '', OAUTH_GMAIL_ID: 'e2e-id', OAUTH_GMAIL_SECRET: 'e2e-secret', OAUTH_GMAIL_PUBLIC: '' } });
  app.stdout!.on('data', (c) => log += c); app.stderr!.on('data', (c) => log += c);
  for (let i = 0; ; i++) { if ((await fetch(base + '/api/auth/options').catch(() => null))?.ok) return; if (i > 100) throw new Error('server ไม่ขึ้น\n' + log); await new Promise((r) => setTimeout(r, 200)); }
}
const call = async (cookie: string, method: string, path: string, body?: unknown) => {
  const r = await fetch(base + path, { method, redirect: 'manual', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, to: r.headers.get('location') ?? '', body: await r.json().catch(() => null) as any, cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
};
type Who = { id: string; cookie: string; ws: string; mail: string };
const person = async (email: string): Promise<Who> => {
  const r = await call('', 'POST', '/api/auth/signup', { email, password: 'e2e-only-password' }); assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = (await db.query('select id from eco_users where email = $1', [email])).rows[0].id as string; await verified(db, id);
  const ws = (await call(r.cookie, 'POST', '/api/start', { name: 'พื้นที่ทดสอบ' })).body.id as string;
  const mail = (await db.query("insert into eco_sources (account_id, workspace_id, kind, app, name) values ($1,$2,'oauth','gmail','Gmail') returning id", [id, ws])).rows[0].id as string;
  return { id, cookie: r.cookie, ws, mail };
};
const account = async (p: Who) => (await db.query('select plan, credits_left from eco_accounts where id = $1', [p.id])).rows[0] as { plan: string; credits_left: number };
const DENIED = 'บัญชีนี้ยังใช้การเชื่อม Gmail ไม่ได้';

// ตรวจทุกทางที่สิทธิ์เจ้าของเปิดให้ ด้วย session เดิม
async function check(p: Who, owner: boolean, plan: string) {
  assert.equal((await call(p.cookie, 'GET', '/api/admin/ai')).status, owner ? 200 : 403, 'หน้า admin');
  assert.equal((await call(p.cookie, 'GET', '/api/state?lite')).body.plan, owner ? 'owner' : plan);
  const go = await call(p.cookie, 'GET', '/api/oauth/gmail?ws=' + p.ws);
  assert.equal(go.to.startsWith('https://accounts.google.com/'), owner, 'เริ่มเชื่อม Gmail: ' + go.to);
  const read = await call(p.cookie, 'POST', '/api/sources/' + p.mail);       // อ่านกล่องที่เชื่อมไว้แล้ว
  assert.equal(read.status, 400); assert.equal(read.body.error === DENIED, !owner, 'อ่าน Gmail: ' + read.body.error);
}
async function ask(p: Who) {
  const rid = randomUUID(), had = (await account(p)).credits_left, n = calls, order = () => call(p.cookie, 'POST', '/api/ai', { action: 'ask', ws: p.ws, requestId: rid, text: 'ทดสอบ' });
  const first = await order(); assert.equal(first.status, 200, JSON.stringify(first.body)); await order();   // ส่งคำขอเดิมซ้ำ
  assert.equal(calls, n + 1, 'คำขอเดิมไม่เรียก Claude ซ้ำ');
  return had - (await account(p)).credits_left;
}

before(async () => {
  await db.query('drop schema public cascade; create schema public');
  execFileSync('node', ['server/scripts/migrate.ts'], { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
  await db.query('update eco_ai_settings set enabled = true'); await db.query('update eco_auth_settings set private_mode = false');
  await new Promise<void>((ok) => claude.listen(AI, ok));
});
after(async () => { await stop(); claude.close(); await db.end(); });

test('เปลี่ยนรายชื่อเจ้าของแล้ว deploy ใหม่: session เดิมได้และเสียสิทธิ์ตามรายชื่อ', async () => {
  await deploy(A);
  const a = await person(A), b = await person(B), price = (await db.query("select credits from eco_ai_actions where id = 'ask'")).rows[0].credits as number;
  // แพ็กเกจเสียเงินของ B ตั้งในฐานทิ้งได้เอง เพื่อดูว่าแพ็กเกจเดิมไม่หายระหว่างเข้าและออกจากรายชื่อ
  await db.query("update eco_accounts set plan = 'plus', credits_left = 1000, plan_until = now() + interval '30 days' where id = $1", [b.id]);
  await check(a, true, 'free'); await check(b, false, 'plus');
  assert.equal(await ask(a), 0, 'เจ้าของไม่ถูกหัก'); assert.equal(await ask(b), price);

  await deploy(B);
  await check(a, false, 'free'); await check(b, true, 'plus');
  assert.equal(await ask(a), price, 'ถอนแล้วหัก credits ครั้งเดียว'); assert.equal(await ask(b), 0);

  await deploy('');
  await check(a, false, 'free'); await check(b, false, 'plus');
  assert.equal(await ask(b), price);
  assert.equal((await account(a)).plan, 'free'); assert.equal((await account(b)).plan, 'plus');
});
