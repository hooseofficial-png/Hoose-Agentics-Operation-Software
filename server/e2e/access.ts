// เว็บปิดให้เฉพาะคนที่ได้รับเชิญ: คนนอกเห็นหน้า /private และใช้ API ไม่ได้ · ผ่าน server ที่ build แล้ว
// ต้อง npm run build ก่อน · ล้าง schema public ของฐานที่ชี้ไป · ไม่เรียก Claude ไม่ส่งอีเมล
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import pg from 'pg';
import { verified } from '../src/account.ts';

const url = process.env.TEST_DATABASE_URL; if (!url) throw new Error('ตั้ง TEST_DATABASE_URL เป็นฐานทิ้งได้ก่อน');
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) throw new Error('ชุดนี้ล้าง schema public จึงรันได้เฉพาะฐานในเครื่อง');
const PORT = 3292, base = 'http://localhost:' + PORT, PASS = 'e2e-only-password', BOSS = 'boss@access.e2e.example', TEAM = 'team@access.e2e.example', OLD = 'old@access.e2e.example';
const db = new pg.Pool({ connectionString: url }); let app: ChildProcess, log = '';
const call = async (cookie: string, method: string, path: string, body?: unknown) => {
  const r = await fetch(base + path, { method, redirect: 'manual', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), text = await r.text();
  let json: any = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, body: json, text, to: (r.headers.get('location') ?? '').replace(base, ''), cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
};
const join = (email: string) => call('', 'POST', '/api/auth/signup', { email, password: PASS });
const enter = (email: string) => call('', 'POST', '/api/auth/login', { email, password: PASS });
const prove = async (email: string) => verified(db, (await db.query('select id from eco_users where email = $1', [email])).rows[0].id);

// session ของ GHOLA ใช้กับ QUARK ไม่ได้ แม้ย้าย token ไปใส่ใน cookie ของ QUARK
const outside = async (lab: string) => {
  const t = lab.match(/ghola_s=([^;]+)/)?.[1]; assert.ok(t, 'ไม่ได้ session ของ GHOLA'); assert.doesNotMatch(lab, /eco_s=/);
  for (const c of [lab, 'eco_s=' + t]) { for (const p of ['/api/state', '/api/files?ws=home', '/api/live?ws=home', '/api/admin/access', '/api/subs']) assert.equal((await call(c, 'GET', p)).status, 401, p); assert.equal((await call(c, 'POST', '/api/ai', {})).status, 401); assert.equal((await call(c, 'POST', '/api/start', { name: 'x', kind: 'ทีม' })).status, 401); assert.equal((await call(c, 'GET', '/overview')).to, '/private'); }
};

before(async () => {
  await db.query('drop schema public cascade; create schema public');
  execFileSync('node', ['server/scripts/migrate.ts'], { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
  app = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], { env: { ...process.env, DATABASE_URL: url, TOKEN_KEY: 'e2e-only-key-not-used-anywhere-else', OWNER_EMAIL: BOSS, RESEND_API_KEY: '', OAUTH_GOOGLE_ID: '', OAUTH_GOOGLE_SECRET: '' } });
  app.stdout!.on('data', (c) => log += c); app.stderr!.on('data', (c) => log += c);
  for (let i = 0; ; i++) { if ((await fetch(base + '/api/auth/options').catch(() => null))?.ok) break; if (i > 100) throw new Error('server ไม่ขึ้น\n' + log); await new Promise((r) => setTimeout(r, 200)); }
});
after(async () => { app?.kill(); await db.end(); });

test('คนนอก: เห็นหน้าเฉพาะทีมงานภายใน สมัครไม่ได้ · หน้าเดิมที่ต้องเปิดได้ยังเปิดได้', async () => {
  for (const p of ['/overview', '/office', '/connect']) { const r = await call('', 'GET', p); assert.equal(r.status, 307, p); assert.equal(r.to, '/private', p); }
  const page = await call('', 'GET', '/private'); assert.equal(page.status, 200); assert.match(page.text, /ขออภัย ตอนนี้เปิดเฉพาะทีมงานภายใน/); assert.match(page.text, /noindex/);
  assert.match((await call('', 'GET', '/private?no=1')).text, /อีเมลนี้ยังไม่ได้รับเชิญ/);
  const r = await join('stranger@access.e2e.example'); assert.equal(r.status, 403); assert.equal(r.body.error, 'private'); assert.equal(r.cookie, '');
  for (const p of ['/login', '/terms', '/privacy', '/verify', '/reset']) assert.equal((await call('', 'GET', p)).status, 200, p);
});

test('เจ้าของเชิญ → ทีมงานสมัคร ยืนยัน แล้วเข้าได้ → เอาออกแล้วหลุดทันที', async () => {
  const b = await join(BOSS); assert.equal(b.status, 201, b.text); assert.equal((await call(b.cookie, 'GET', '/api/admin/access')).status, 401, 'เจ้าของก็ต้องยืนยันอีเมล'); await prove(BOSS);
  const add = await call(b.cookie, 'POST', '/api/admin/access', { emails: [TEAM.toUpperCase()] }); assert.equal(add.status, 201, add.text); assert.equal(add.body.added, 1);
  assert.equal((await call(b.cookie, 'POST', '/api/admin/access', { emails: ['x'] })).status, 400);
  const t = await join(TEAM); assert.equal(t.status, 201, t.text);
  assert.equal((await call(t.cookie, 'GET', '/overview')).to, '/private'); assert.equal((await call(t.cookie, 'GET', '/api/state')).status, 401); assert.match((await call(t.cookie, 'GET', '/private')).text, /ยืนยันอีเมลก่อนเข้าใช้/);
  assert.equal((await call(t.cookie, 'POST', '/api/auth/verify/send')).status, 503, 'ถึงขั้นส่งอีเมล ไม่ใช่ 401');
  await prove(TEAM); assert.equal((await call(t.cookie, 'GET', '/api/state')).status, 200); assert.equal((await call(t.cookie, 'GET', '/overview')).to, '/start'); assert.equal((await call(t.cookie, 'GET', '/private')).to, '/overview');
  assert.equal((await call(t.cookie, 'GET', '/api/admin/access')).status, 403); assert.equal((await call(t.cookie, 'POST', '/api/admin/access', { emails: [OLD] })).status, 403); assert.equal((await call('', 'GET', '/api/admin/access')).status, 401);
  assert.equal((await call(b.cookie, 'DELETE', '/api/admin/access', { email: TEAM })).status, 200); assert.equal((await call(b.cookie, 'DELETE', '/api/admin/access', { email: TEAM })).status, 404);
  assert.equal((await call(t.cookie, 'GET', '/api/state')).status, 401); assert.equal((await call(t.cookie, 'GET', '/overview')).to, '/private');
  const again = await enter(TEAM); assert.equal(again.status, 403); assert.equal(again.body.error, 'private'); assert.equal(again.cookie, '');
  const lab = await call('', 'POST', '/api/ghola/auth', { do: 'in', email: TEAM, password: PASS }); assert.equal(lab.status, 200, 'GHOLA ไม่ใช้รายชื่อเชิญ'); await outside(lab.cookie);
});

test('GHOLA เปิดแยก: คนนอกเปิดหน้า สมัคร และเข้าใหม่ได้ แต่บัญชีนั้นเข้า QUARK ไม่ได้ทุกทาง', async () => {
  const e = 'lab@access.e2e.example', page = await call('', 'GET', '/ghola'); assert.equal(page.status, 200); assert.match(page.text, /Agentic Training Labs/); assert.equal((await call('', 'GET', '/api/ghola/boot')).status, 401);
  const up = await call('', 'POST', '/api/ghola/auth', { do: 'up', email: e, password: PASS }); assert.equal(up.status, 201, up.text); assert.equal((await call(up.cookie, 'GET', '/api/ghola/boot')).status, 200); await outside(up.cookie);
  await prove(e); await outside(up.cookie); const q = await enter(e); assert.equal(q.status, 403); assert.equal(q.cookie, '');
  const back = await call('', 'POST', '/api/ghola/auth', { do: 'in', email: e, password: PASS }); assert.equal(back.status, 200); assert.equal((await call(back.cookie, 'GET', '/api/ghola/boot')).body.me.ai, false, 'คนนอกยังใช้ AI ไม่ได้');
  assert.equal((await join('stranger@access.e2e.example')).status, 403, 'สมัครทาง QUARK ยังปิด');
  await db.query('update eco_auth_settings set signup_open = false'); assert.equal((await call('', 'POST', '/api/ghola/auth', { do: 'up', email: 'late@access.e2e.example', password: PASS })).status, 403, 'ปิดรับสมัครแล้วปิดทั้งสองแอป'); await db.query('update eco_auth_settings set signup_open = true');
});

test('เปิดเว็บกลับ: ทุกอย่างเหมือนเดิม และข้อมูลบัญชีเดิมอยู่ครบ', async () => {
  const b = await enter(BOSS); assert.equal(b.status, 200); assert.equal((await call(b.cookie, 'PATCH', '/api/admin/access', { closed: 'no' })).status, 400);
  assert.equal((await call(b.cookie, 'PATCH', '/api/admin/access', { closed: false })).body.closed, false);
  assert.equal((await call('', 'GET', '/overview')).to, '/login'); assert.equal((await call('', 'GET', '/private')).to, '/login'); assert.equal((await call('', 'GET', '/ghola')).status, 200);
  assert.equal((await join(OLD)).status, 201); assert.equal((await enter(TEAM)).status, 200);
});
