// ทางเข้าทุกทางตอนเว็บปิดให้เฉพาะคนที่ได้รับเชิญ: Google Login, ลิงก์ยืนยันอีเมล, ตั้งรหัสใหม่ และหน้าที่เปิดค้างไว้ตอนถูกถอนสิทธิ์
// ต้อง npm run build ก่อน · ล้าง schema public ของฐานที่ชี้ไป · Google และ Resend เป็นตัวจำลอง ไม่เรียก Claude
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import pg from 'pg';

const url = process.env.TEST_DATABASE_URL; if (!url) throw new Error('ตั้ง TEST_DATABASE_URL เป็นฐานทิ้งได้ก่อน');
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) throw new Error('ชุดนี้ล้าง schema public จึงรันได้เฉพาะฐานในเครื่อง');
const PORT = 3297, MAIL = 4297, base = 'http://localhost:' + PORT, PASS = 'e2e-only-password', at = (n: string) => n + '@entry.e2e.example', BOSS = at('boss');
const db = new pg.Pool({ connectionString: url }), box: { to: string; text: string }[] = []; let app: ChildProcess, log = '';
const resend = http.createServer((q, w) => { let raw = ''; q.on('data', (c) => raw += c); q.on('end', () => { const m = JSON.parse(raw); box.push({ to: m.to[0], text: m.text }); w.writeHead(200, { 'content-type': 'application/json' }); w.end('{"id":"m"}'); }); });
const call = async (cookie: string, method: string, path: string, body?: unknown) => {
  const r = await fetch(base + path, { method, redirect: 'manual', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), text = await r.text();
  let json: any = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, body: json, text, to: (r.headers.get('location') ?? '').replace(base, ''), cookie: r.headers.getSetCookie().filter((c) => !/=;/.test(c)).map((c) => c.split(';')[0]).join('; ') };
};
// กดปุ่ม Google จริง: ขอ state จาก server → กลับมาที่ callback พร้อม cookie ชุดเดิม
const google = async (email: string, proven = true, next = '') => { const go = await call('', 'GET', '/api/auth/google' + next), state = new URL(go.to).searchParams.get('state')!; return call(go.cookie, 'GET', '/api/auth/google/callback?state=' + state + '&code=' + encodeURIComponent(email + '|' + (proven ? 'yes' : 'no'))); };
const link = (to: string, page: string) => { const m = box.filter((x) => x.to === to && x.text.includes('/' + page + '#')).pop(); assert.ok(m, 'ไม่มีอีเมลถึง ' + to); return m.text.match(/#([\w-]{43})/)![1]; };
const count = async (email: string) => (await db.query('select count(*)::int n from eco_users where email = $1', [email])).rows[0].n;
let boss = '';

before(async () => {
  await db.query('drop schema public cascade; create schema public'); await new Promise<void>((f) => resend.listen(MAIL, '127.0.0.1', f));
  execFileSync('node', ['server/scripts/migrate.ts'], { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
  app = spawn('node', ['--import', './server/e2e/fake/google.mjs', 'node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], { env: { ...process.env, DATABASE_URL: url, TOKEN_KEY: 'e2e-only-key-not-used-anywhere-else', OWNER_EMAIL: BOSS, APP_URL: base, RESEND_API_KEY: 'e2e', MAIL_FROM: 'QUARK <no@e2e.example>', RESEND_BASE_URL: 'http://127.0.0.1:' + MAIL, OAUTH_GOOGLE_ID: 'e2e-id', OAUTH_GOOGLE_SECRET: 'e2e-secret', OAUTH_GHOLA_ID: 'e2e-lab', OAUTH_GHOLA_SECRET: 'e2e-secret' } });
  app.stdout!.on('data', (c) => log += c); app.stderr!.on('data', (c) => log += c);
  for (let i = 0; ; i++) { if ((await fetch(base + '/api/auth/options').catch(() => null))?.ok) break; if (i > 100) throw new Error('server ไม่ขึ้น\n' + log); await new Promise((r) => setTimeout(r, 200)); }
});
after(async () => { app?.kill(); resend.close(); await db.end(); });

test('Google: เจ้าของได้สิทธิ์ครบ · คนที่ได้รับเชิญเข้าได้ · คนไม่ได้รับเชิญไม่ได้บัญชีและไม่ได้ session', async () => {
  const b = await google(BOSS); assert.equal(b.to, '/start', log); boss = b.cookie;
  assert.equal((await call(boss, 'GET', '/api/state')).body.plan, 'owner'); assert.equal((await call(boss, 'GET', '/api/admin/ai')).status, 200); assert.equal((await call(boss, 'GET', '/api/admin/access')).status, 200);
  const no = await google(at('stranger')); assert.match(no.to, /^\/private/); assert.equal(no.cookie, ''); assert.equal(await count(at('stranger')), 0);
  // GHOLA เปิดแยก: คนนอกเข้าด้วย Google ได้เฉพาะ GHOLA แล้วกลับมาเข้า QUARK ก็ยังไม่ได้
  const lab = await google(at('lab'), true, '?next=ghola'); assert.equal(lab.to, '/ghola', log); assert.match(lab.cookie, /ghola_s=/); assert.doesNotMatch(lab.cookie, /eco_s=/); assert.equal((await call(lab.cookie, 'GET', '/api/ghola/boot')).status, 200); assert.equal((await call(lab.cookie, 'GET', '/api/state')).status, 401); assert.match((await google(at('lab'))).to, /^\/private/);
  assert.equal((await call(boss, 'POST', '/api/admin/access', { emails: [at('guest'), at('mail'), at('open')] })).status, 201);
  assert.match((await google(at('guest'), false)).to, /google_email/, 'Google ยังไม่ยืนยันอีเมล = ไม่ให้เข้า');
  const g = await google(at('guest')); assert.equal(g.to, '/start'); assert.equal((await call(g.cookie, 'GET', '/api/state')).status, 200); assert.equal((await call(g.cookie, 'GET', '/api/state')).body.plan, 'free'); assert.equal((await call(g.cookie, 'GET', '/api/admin/ai')).status, 403);
  // ถอนสิทธิ์: session เดิมใช้ไม่ได้ และเข้าด้วย Google ใหม่ก็ไม่ได้
  assert.equal((await call(boss, 'DELETE', '/api/admin/access', { email: at('guest') })).status, 200);
  for (const p of ['/api/state', '/api/problems?ws=home', '/api/sources?ws=home', '/api/outcomes?ws=home&asset=a', '/api/outcomes/file?ws=home&asset=a&as=pdf', '/api/files?ws=home', '/api/live?ws=home', '/api/subs']) assert.equal((await call(g.cookie, 'GET', p)).status, 401, p);
  for (const p of ['/api/ai', '/api/office/task', '/api/office/run']) assert.equal((await call(g.cookie, 'POST', p, {})).status, 401, p);
  const again = await google(at('guest')); assert.match(again.to, /^\/private/); assert.equal(again.cookie, '');
});

test('ยืนยันอีเมล: คนที่ได้รับเชิญได้ลิงก์จริง ใช้ครั้งเดียว ได้ 100 credits ครั้งเดียว · ถอนสิทธิ์แล้วตั้งรหัสใหม่ก็ยังเข้าไม่ได้', async () => {
  const e = at('mail'), u = await call('', 'POST', '/api/auth/signup', { email: e, password: PASS }); assert.equal(u.status, 201, u.text); assert.equal((await call(u.cookie, 'GET', '/api/state')).status, 401);
  const t = link(e, 'verify'); assert.equal((await call('', 'POST', '/api/auth/verify', { token: t })).body.credits, 100); assert.equal((await call('', 'POST', '/api/auth/verify', { token: t })).status, 410);
  assert.equal((await call(u.cookie, 'GET', '/api/state')).body.creditsLeft, 100);
  assert.equal((await call(boss, 'DELETE', '/api/admin/access', { email: e })).status, 200);
  await call('', 'POST', '/api/auth/forgot', { email: e }); for (let i = 0; i < 50 && !box.some((x) => x.to === e && x.text.includes('/reset#')); i++) await new Promise((f) => setTimeout(f, 100)); // ส่งหลังตอบแล้ว
  const r = await call('', 'POST', '/api/auth/reset', { token: link(e, 'reset'), password: PASS + '2' });
  assert.equal(r.status, 200, r.text); assert.equal(r.cookie, ''); assert.equal((await call(u.cookie, 'GET', '/api/state')).status, 401); assert.equal((await call('', 'POST', '/api/auth/login', { email: e, password: PASS + '2' })).status, 403);
});

test('หน้าภาพรวมที่เปิดค้างไว้: ถอนสิทธิ์หรือออกจากระบบแล้วข้อมูลสดหยุดภายในไม่กี่วินาที', async () => {
  const live = async (cookie: string, ws: string) => { const r = await fetch(base + '/api/live?ws=' + ws, { headers: { cookie } }); assert.equal(r.status, 200); const rd = r.body!.getReader(); let text = ''; while (!text.includes('data: ')) text += new TextDecoder().decode((await rd.read()).value); return rd; };
  // อ่านต่อจนปลายทางปิดเอง · เกินเวลา = ยังส่งอยู่
  const ends = async (rd: ReadableStreamDefaultReader) => { const stop = Date.now() + 12_000; for (;;) { const r = await Promise.race([rd.read(), new Promise<null>((f) => setTimeout(f, Math.max(0, stop - Date.now()), null))]); if (!r) { rd.cancel(); return false; } if (r.done) return true; } };
  const g = await google(at('open')), ws = (await call(g.cookie, 'POST', '/api/start', { name: 'ทดสอบ', kind: 'ทีม' })).body.id, h = await google(at('open'));
  const a = await live(g.cookie, ws), b = await live(h.cookie, ws);
  assert.equal((await call(g.cookie, 'GET', '/logout')).status < 400, true); assert.equal(await ends(a), true, 'ออกจากระบบแล้วต้องหยุดส่ง');
  assert.ok((await Promise.race([b.read(), new Promise<any>((f) => setTimeout(f, 8000, { done: true }))])).done === false, 'เครื่องอื่นที่ยังมีสิทธิ์ต้องไม่ถูกตัด');
  assert.equal((await call(boss, 'DELETE', '/api/admin/access', { email: at('open') })).status, 200); assert.equal(await ends(b), true, 'ถอนสิทธิ์แล้วต้องหยุดส่ง');
});
