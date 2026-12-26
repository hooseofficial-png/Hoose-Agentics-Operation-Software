// แอปที่เชื่อมไว้ (Connect): token หมดอายุแล้วมีหลายคำขอพร้อมกัน ต้องต่ออายุครั้งเดียว · ผ่าน server ที่ build แล้ว
// ผู้ให้บริการหลายเจ้าเปลี่ยน refresh token ทุกครั้งและยกเลิกสิทธิ์ถ้าใช้ตัวเก่าซ้ำ · ต้อง npm run build ก่อน · ล้าง schema public ของฐานที่ชี้ไป · ผู้ให้บริการเป็นตัวจำลอง
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import pg from 'pg';
import { verified } from '../src/account.ts';

const url = process.env.TEST_DATABASE_URL; if (!url) throw new Error('ตั้ง TEST_DATABASE_URL เป็นฐานทิ้งได้ก่อน');
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) throw new Error('ชุดนี้ล้าง schema public จึงรันได้เฉพาะฐานในเครื่อง');
const PORT = 3298, APP = 4298, base = 'http://localhost:' + PORT, away = 'http://127.0.0.1:' + APP, KEY = 'e2e-only-key-not-used-anywhere-else';
process.env.TOKEN_KEY = KEY; const { seal } = await import('../../lib/seal.ts');
const db = new pg.Pool({ connectionString: url }); const twin = 'http://localhost:' + (PORT + 100); let app: ChildProcess, app2: ChildProcess, log = '', turn = 1, dead = false, asked = 0;
// ผู้ให้บริการแบบเข้ม: refresh token ใช้ได้ครั้งเดียว ใช้ซ้ำ = ถอนสิทธิ์ทั้งหมด
const provider = http.createServer((q, w) => { let raw = ''; q.on('data', (c) => raw += c); q.on('end', () => {
  const send = (x: unknown, code = 200) => { w.writeHead(code, { 'content-type': 'application/json' }); w.end(JSON.stringify(x)); };
  if (q.url === '/token') { asked++; const t = new URLSearchParams(raw).get('refresh_token'); return void setTimeout(() => { if (dead || t !== 'r' + turn) { dead = true; return send({ error: 'invalid_grant' }, 400); } turn++; send({ access_token: 'a' + turn, refresh_token: 'r' + turn, expires_in: 3600 }); }, 150); }
  if (dead || q.headers.authorization !== 'Bearer a' + turn) return send({}, 401);
  const m = JSON.parse(raw || '{}'); if (m.id === undefined) { w.writeHead(202); return w.end(); }
  send({ jsonrpc: '2.0', id: m.id, result: m.method === 'tools/list' ? { tools: [{ name: 'search', description: 'ค้นหา', annotations: { readOnlyHint: true } }] } : { protocolVersion: '2025-06-18' } });
}); });
const call = async (cookie: string, method: string, path: string, body?: unknown, host = base) => { const r = await fetch(host + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); return { status: r.status, body: await r.json().catch(() => null) as any, cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') }; };

before(async () => {
  await db.query('drop schema public cascade; create schema public'); await new Promise<void>((f) => provider.listen(APP, '127.0.0.1', f));
  execFileSync('node', ['server/scripts/migrate.ts'], { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' }); await db.query('update eco_auth_settings set private_mode = false');
  // สอง server ต่อฐานเดียวกัน เหมือนหลาย instance บน Vercel
  const start = (port: number) => spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(port)], { env: { ...process.env, DATABASE_URL: url, TOKEN_KEY: KEY, OWNER_EMAIL: '', RESEND_API_KEY: '', OAUTH_GOOGLE_ID: '', OAUTH_GOOGLE_SECRET: '' } });
  app = start(PORT); app2 = start(PORT + 100);
  app.stdout!.on('data', (c) => log += c); app.stderr!.on('data', (c) => log += c);
  for (const host of [base, twin]) for (let i = 0; ; i++) { if ((await fetch(host + '/api/auth/options').catch(() => null))?.ok) break; if (i > 100) throw new Error('server ไม่ขึ้น\n' + log); await new Promise((r) => setTimeout(r, 200)); }
});
after(async () => { app?.kill(); app2?.kill(); provider.closeAllConnections(); provider.close(); await db.end(); });

test('token หมดอายุ + 6 คำขอพร้อมกันจากสอง server: ต่ออายุครั้งเดียว ทุกคำขอสำเร็จ การเชื่อมไม่หลุด', async () => {
  const email = 'a@connect.e2e.example', u = await call('', 'POST', '/api/auth/signup', { email, password: 'e2e-only-password' }), id = (await db.query('select id from eco_users where email = $1', [email])).rows[0].id; await verified(db, id);
  const ws = (await call(u.cookie, 'POST', '/api/start', { name: 'ทดสอบ', kind: 'ทีม' })).body.id;
  const s = (await db.query("insert into eco_sources (account_id, workspace_id, kind, app, name, status) values ($1,$2,'oauth','notion','Notion','ok') returning id", [id, ws])).rows[0].id;
  await db.query("insert into eco_oauth_tokens (source_id, access_enc, refresh_enc, expires_at, extra) values ($1,$2,$3, now() - interval '1 minute', $4)", [s, seal('a1'), seal('r1'), { mcp: seal(JSON.stringify({ url: away + '/mcp', token: away + '/token', resource: away + '/mcp', client_id: 'c', redirect: base })) }]);
  const all = await Promise.all(Array.from({ length: 6 }, (_, i) => call(u.cookie, 'POST', '/api/sources/' + s, undefined, i % 2 ? twin : base)));
  assert.deepEqual(all.map((r) => r.status), Array(6).fill(200), JSON.stringify(all.map((r) => r.body))); assert.equal(asked, 1);
  assert.deepEqual((await db.query('select status, last_error from eco_sources where id = $1', [s])).rows[0], { status: 'ok', last_error: null });
  await db.query("update eco_oauth_tokens set expires_at = now() - interval '1 minute'"); assert.equal((await call(u.cookie, 'POST', '/api/sources/' + s)).status, 200); assert.equal(asked, 2, 'หมดอายุรอบถัดไปต่อได้ปกติ');
});
