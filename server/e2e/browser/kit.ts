// ตัวช่วยของชุดเบราว์เซอร์: ฐานในเครื่อง + server ที่ build แล้ว + Claude จำลอง + Chromium
// Playwright ไม่อยู่ใน package.json (ใช้ตัวที่ติดตั้งในเครื่อง) · TEST_DATABASE_URL=... npm run e2e:browser · ล้าง schema public ของฐานนั้น
import http from 'node:http';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import pg from 'pg';
import { verified } from '../../src/account.ts';

const url = process.env.TEST_DATABASE_URL; if (!url) throw new Error('ตั้ง TEST_DATABASE_URL เป็นฐานทิ้งได้ก่อน');
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) throw new Error('ชุดนี้ล้าง schema public จึงรันได้เฉพาะฐานในเครื่อง');
const PORT = Number(process.env.E2E_PORT ?? 3295), AI = PORT + 1000;   // แยกพอร์ตและฐานได้เมื่อรันหลายชุดพร้อมกัน
export const base = 'http://localhost:' + PORT, db = new pg.Pool({ connectionString: url }), PASS = 'e2e-only-password';

// Claude จำลอง: ai.next = ผลของคำขอถัดไป · ai.hold = คิวยังไม่เสร็จจนกว่าจะปล่อย · ai.ms = เวลาที่ใช้ตอบ
export const ai = { next: 'ok' as 'ok' | 'error', hold: false, ms: 0, asked: [] as string[] };
const usage = { input_tokens: 100, output_tokens: 20 }, queue = new Map<string, { custom: string; end: 'succeeded' | 'errored' | 'canceled' | null }>();
const FILE = '# แผนเปิดตัว\n\n## เป้าหมาย\nเนื้อหาผลงานจากคิว\n\n| ช่องทาง | งบ |\n|---|---|\n| LINE | 1,000 |';
const reply = (props: string[], sent: string) => {
  const keys = [...sent.matchAll(/\\"key\\":\\"([^"\\]+)\\"/g)].map((m) => m[1]), rooms = [...new Set([...sent.matchAll(/\\"room\\":\\"([^"\\]+)\\"/g)].map((m) => m[1]))];
  if (props.includes('turns')) return { turns: (rooms.length ? rooms : ['ทีม']).map((room) => ({ room, kind: 'present', text: 'ข้อเสนอของ ' + room })), items: [{ title: 'เปิดตัวในไตรมาสหน้า', from: rooms[0] ?? 'ทีม', detail: 'ใช้งบเดิม', risk: 'คนไม่พอ' }] };
  return { summary: 'โครงที่ Claude จำลองวางให้', steps: ['หาข้อมูล', 'ร่างแผน'], assign: keys.slice(0, 1).map((key) => ({ key, task: 'ร่างแผน' })), missing: [], ctas: [] };
};
const claude = http.createServer((q, w) => {
  let raw = ''; q.on('data', (c) => raw += c); q.on('end', () => {
    const send = (x: unknown, code = 200) => { w.writeHead(code, { 'content-type': 'application/json' }); w.end(typeof x === 'string' ? x : JSON.stringify(x)); };
    const path = q.url!.split('?')[0], [, , , , id, sub] = path.split('/');
    if (path === '/v1/messages/count_tokens') return send({ input_tokens: 100 });
    if (path === '/v1/messages') {
      const props = Object.keys(JSON.parse(raw).output_config?.format?.schema?.properties ?? {}), bad = ai.next === 'error'; ai.asked.push(props.includes('turns') ? 'meet' : props.includes('steps') ? 'brief' : 'other');
      return void setTimeout(() => bad ? send({ error: { type: 'invalid_request_error' } }, 400) : send({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(reply(props, raw)) }], usage }), ai.ms);
    }
    if (path === '/v1/messages/batches' && q.method === 'POST') { const name = 'batch_' + (queue.size + 1); ai.asked.push('run'); queue.set(name, { custom: JSON.parse(raw).requests[0].custom_id, end: ai.next === 'error' ? 'errored' : ai.hold ? null : 'succeeded' }); return send({ id: name }); }
    const b = queue.get(id); if (!b) return send({}, 404);
    if (sub === 'cancel') { b.end = 'canceled'; return send({ id }); }
    if (sub === 'results') return send(JSON.stringify({ custom_id: b.custom, result: b.end === 'succeeded' ? { type: 'succeeded', message: { stop_reason: 'end_turn', usage, content: [{ type: 'text', text: JSON.stringify({ summary: 'เสร็จ', files: [{ name: 'แผนเปิดตัว', by: 'ceo', text: FILE }] }) }] } } : { type: b.end } }) + '\n');
    send({ id, processing_status: b.end ? 'ended' : 'in_progress', results_url: b.end ? 'ready' : null });
  });
});
export const release = () => { ai.hold = false; for (const b of queue.values()) b.end ??= 'succeeded'; };

let app: ChildProcess, log = ''; export let browser: any;
export let devices: any;
export async function up(env: Record<string, string> = {}) {
  await db.query('drop schema public cascade; create schema public');
  execFileSync('node', ['server/scripts/migrate.ts'], { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
  await db.query('update eco_ai_settings set enabled = true'); await db.query('update eco_auth_settings set private_mode = false'); await new Promise<void>((ok) => claude.listen(AI, ok));
  app = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], { env: { ...process.env, DATABASE_URL: url, TOKEN_KEY: 'e2e-only-key-not-used-anywhere-else', ANTHROPIC_API_KEY: 'e2e-not-a-key', ANTHROPIC_BASE_URL: 'http://127.0.0.1:' + AI, OWNER_EMAIL: '', RESEND_API_KEY: '', ...env } });
  app.stdout!.on('data', (c) => log += c); app.stderr!.on('data', (c) => log += c);
  for (let i = 0; ; i++) { if ((await fetch(base + '/api/auth/options').catch(() => null))?.ok) break; if (i > 100) throw new Error('server ไม่ขึ้น\n' + log); await new Promise((r) => setTimeout(r, 200)); }
  const pw = createRequire(import.meta.url)('playwright'); devices = pw.devices; browser = await pw.chromium.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' } });   // ไม่ใช่ UTF-8 แล้ว Chromium ทิ้งชื่อไฟล์ภาษาไทย
}
export async function down() { await browser?.close(); app?.kill(); claude.close(); claude.closeAllConnections(); await db.end(); }

export type Who = { id: string; email: string; cookie: string; ws: string };
export const call = async (cookie: string, method: string, path: string, body?: unknown) => { const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, body: await r.json().catch(() => null) as any, cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') }; };
export async function person(name: string, ws = 'บริษัททดสอบ'): Promise<Who> {
  const email = name + '@browser.e2e.example', r = await call('', 'POST', '/api/auth/signup', { email, password: PASS }); if (r.status !== 201) throw new Error(JSON.stringify(r.body));
  const id = (await db.query('select id from eco_users where email = $1', [email])).rows[0].id as string; await verified(db, id);
  await db.query("update eco_accounts set plan = 'plus', credits_left = 1000, plan_until = now() + interval '30 days' where id = $1", [id]);
  const made = await call(r.cookie, 'POST', '/api/start', { name: ws, kind: 'ทีม' }); if (made.status !== 200) throw new Error(JSON.stringify(made.body)); return { id, email, cookie: r.cookie, ws: made.body.id };
}
export const credits = async (p: Who) => (await db.query('select credits_left from eco_accounts where id = $1', [p.id])).rows[0].credits_left as number;
export const price = async (a: string) => (await db.query('select credits from eco_ai_actions where id = $1', [a])).rows[0].credits as number;

// เครื่องหนึ่งเครื่อง = context ของตัวเอง (cookie และ localStorage แยก) · ล็อกอินด้วยรหัสจริงได้ session ใหม่
export async function device(p: Who, opt: Record<string, unknown> = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'th-TH', ...opt }), r = await call('', 'POST', '/api/auth/login', { email: p.email, password: PASS });
  await ctx.addCookies(r.cookie.split('; ').map((c) => { const i = c.indexOf('='); return { name: c.slice(0, i), value: c.slice(i + 1), url: base }; }));
  const page = await ctx.newPage(), errors: string[] = []; page.on('pageerror', (e: Error) => errors.push(String(e))); page.setDefaultTimeout(15_000);
  return { ctx, page, errors, open: async (path: string) => { await page.goto(base + path); await page.waitForFunction(() => !!(window as any).__ecoReal && !document.querySelector('[aria-busy="true"]')); await page.waitForTimeout(600); } };
}
export const until = async <T>(f: () => Promise<T>, what: string, ms = 30_000): Promise<T> => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) throw new Error('รอไม่ถึง: ' + what); await new Promise((r) => setTimeout(r, 200)); } };
export const space = (page: any): Promise<any> => page.evaluate(() => (window as any).__hooseEco4.get());
