// O-02.1 ผ่านหน้า Office จริงใน Chromium: ตั้ง Objective, สั่งงาน, ถามกลับ, ทำต่อ, สิทธิ์ดูอย่างเดียว · จอคอมและมือถือ
// ต้อง npm run build ก่อน · TEST_DATABASE_URL=... npm run e2e:browser · ล้าง schema public ของฐานนั้น · Claude เป็นตัวจำลองในไฟล์นี้
// Playwright ไม่อยู่ใน package.json (ใช้ตัวที่ติดตั้งในเครื่อง) · SHOTS=<โฟลเดอร์> เก็บภาพหน้าจอ
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import pg from 'pg';
import { verified } from '../../src/account.ts';

const url = process.env.TEST_DATABASE_URL; if (!url) throw new Error('ตั้ง TEST_DATABASE_URL เป็นฐานทิ้งได้ก่อน');
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) throw new Error('ชุดนี้ล้าง schema public จึงรันได้เฉพาะฐานในเครื่อง');
const PORT = 3294, AI = 4294, base = 'http://localhost:' + PORT, db = new pg.Pool({ connectionString: url }), PASS = 'e2e-only-password';
const ai = { ctas: [] as string[], hold: false, asked: [] as { kind: string; raw: string }[] }, queue = new Map<string, { custom: string; end: string | null }>(), usage = { input_tokens: 100, output_tokens: 20 };
const text = (x: unknown) => ({ stop_reason: 'end_turn', usage, content: [{ type: 'text', text: JSON.stringify(x) }] });
const claude = http.createServer((q, w) => { let raw = ''; q.on('data', (c) => raw += c); q.on('end', () => {
  const send = (x: unknown, code = 200) => { w.writeHead(code, { 'content-type': 'application/json' }); w.end(typeof x === 'string' ? x : JSON.stringify(x)); }, path = q.url!.split('?')[0], [, , , , id, sub] = path.split('/');
  if (path.endsWith('count_tokens')) return send({ input_tokens: 100 });
  if (path === '/v1/messages') { ai.asked.push({ kind: 'plan', raw }); return send(text({ summary: 'จะเขียนให้ครบสามแบบ', steps: ['ร่าง', 'ตรวจ'], assign: [], ctas: ai.ctas })); }
  if (path === '/v1/messages/batches' && q.method === 'POST') { const name = 'batch_' + (queue.size + 1); ai.asked.push({ kind: 'run', raw }); queue.set(name, { custom: JSON.parse(raw).requests[0].custom_id, end: ai.hold ? null : 'succeeded' }); return send({ id: name }); }
  const b = queue.get(id); if (!b) return send({}, 404); if (sub === 'results') return send(JSON.stringify({ custom_id: b.custom, result: { type: 'succeeded', message: text({ summary: 'เสร็จ', files: [{ name: 'โพสต์เปิดตัว', by: 'ทีม', text: '# โพสต์\n\nเนื้อหาผลงาน' }] }) } }) + '\n');
  send({ id, processing_status: b.end ? 'ended' : 'in_progress', results_url: b.end ? 'ready' : null }); }); });
const release = () => { ai.hold = false; for (const b of queue.values()) b.end ??= 'succeeded'; };
const call = async (cookie: string, method: string, path: string, body?: unknown) => { const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, body: await r.json().catch(() => null) as any, cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') }; };
type Who = { id: string; email: string; cookie: string; ws: string };
async function person(name: string, start = true): Promise<Who> {
  const email = name + '@orders.e2e.example', r = await call('', 'POST', '/api/auth/signup', { email, password: PASS }); assert.equal(r.status, 201); const id = (await db.query('select id from eco_users where email = $1', [email])).rows[0].id; await verified(db, id);
  await db.query("update eco_accounts set plan = 'plus', credits_left = 1000, plan_until = now() + interval '30 days' where id = $1", [id]); return { id, email, cookie: r.cookie, ws: start ? (await call(r.cookie, 'POST', '/api/start', { name: 'บริษัททดสอบ', kind: 'ทีม' })).body.id : '' };
}
const credits = async (p: Who) => (await db.query('select credits_left n from eco_accounts where id = $1', [p.id])).rows[0].n as number, jobs = async () => (await db.query('select count(*)::int n from eco_office_jobs')).rows[0].n as number;
let app: ChildProcess, browser: any, log = '';
async function device(p: Who, opt: Record<string, unknown> = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'th-TH', ...opt }); await ctx.addCookies(p.cookie.split('; ').map((c) => { const i = c.indexOf('='); return { name: c.slice(0, i), value: c.slice(i + 1), url: base }; }));
  const page = await ctx.newPage(), errors: string[] = []; page.on('pageerror', (e: Error) => errors.push(String(e))); page.on('console', (m: any) => m.type() === 'error' && /Error/.test(m.text()) && errors.push(m.text())); page.on('dialog', (d: any) => d.accept()); page.setDefaultTimeout(15_000);
  const open = async () => { await page.goto(base + '/office'); await page.waitForFunction(() => !!(window as any).__ecoReal && !!document.getElementById('office-map')); await page.waitForTimeout(1500); };
  await open(); return { ctx, page, errors, open };
}
const until = async <T>(f: () => Promise<T>, what: string, ms = 30_000): Promise<T> => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) throw new Error('รอไม่ถึง: ' + what); await new Promise((r) => setTimeout(r, 200)); } };
const space = (page: any): Promise<any> => page.evaluate(() => (window as any).__hooseEco4.get()), work = async (page: any) => Object.values<any>((await space(page)).work ?? {}).sort((x, y) => y.at - x.at);
const shot = async (page: any, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/' + name + '.png' }); };
const compose = async (page: any, words: string, rooms = 1) => { await page.getByRole('button', { name: '+ สั่งงาน', exact: true }).click(); const f = page.getByRole('region', { name: 'สั่งงาน', exact: true }); await f.getByLabel('คำสั่งงาน').fill(words); const chips = f.getByRole('group', { name: 'ส่งให้แผนก' }).getByRole('button').filter({ hasNotText: 'ไม่มี Agent' }); for (let i = 0; i < rooms; i++) if (await chips.nth(i).getAttribute('aria-pressed') !== 'true') await chips.nth(i).click(); return f; };

let a: Who, viewer: Who;
before(async () => {
  await db.query('drop schema public cascade; create schema public'); execFileSync('node', ['server/scripts/migrate.ts'], { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' }); await db.query('update eco_ai_settings set enabled = true'); await new Promise<void>((ok) => claude.listen(AI, ok));
  app = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], { env: { ...process.env, DATABASE_URL: url, TOKEN_KEY: 'e2e-only-key-not-used-anywhere-else', ANTHROPIC_API_KEY: 'e2e-not-a-key', ANTHROPIC_BASE_URL: 'http://127.0.0.1:' + AI, OWNER_EMAIL: '', RESEND_API_KEY: '' } }); app.stdout!.on('data', (c) => log += c); app.stderr!.on('data', (c) => log += c);
  for (let i = 0; ; i++) { if ((await fetch(base + '/api/auth/options').catch(() => null))?.ok) break; if (i > 100) throw new Error('server ไม่ขึ้น\n' + log); await new Promise((r) => setTimeout(r, 200)); }
  browser = await createRequire(import.meta.url)('playwright').chromium.launch(); a = await person('a'); viewer = await person('v', false);
});
after(async () => { await browser?.close(); app?.kill(); claude.close(); claude.closeAllConnections(); await db.end(); });

test('ตั้งและแก้ Objective: อยู่หลังรีเฟรช ไม่เรียก AI ไม่หัก credits ไม่มีงาน Agents ไม่ทำงาน · เปิดห้องและ Agent ก็ไม่เสีย', async () => {
  const d = await device(a), { page } = d, had = await credits(a); await page.getByRole('button', { name: 'ตั้ง Objective' }).click(); const f = page.getByRole('region', { name: 'Objective ขององค์กร' });
  await f.getByLabel('เป้าหมายหลัก').fill('เปิดสาขาที่สองให้ทันไตรมาสหน้า'); await f.getByLabel(/เป้าหมายย่อยของ/).first().fill('หาลูกค้าใหม่ 100 ราย'); await shot(page, 'objective-form'); await f.getByRole('button', { name: 'บันทึก Objective' }).click(); await page.waitForTimeout(2500); await shot(page, 'objective-note');
  await d.open(); const note = page.getByRole('button', { name: /กดเพื่อดูหรือแก้/ }); assert.match(await note.innerText(), /เปิดสาขาที่สอง[\s\S]*หาลูกค้าใหม่/); await note.click(); await f.getByLabel('เป้าหมายหลัก').fill('เปิดสาขาที่สาม'); await f.getByRole('button', { name: 'บันทึก Objective' }).click();
  await page.getByRole('button', { name: '‹ แผง' }).click(); await page.getByRole('tab', { name: /^ห้อง/ }).click(); await page.getByRole('complementary').getByRole('button', { name: /Agents ·/ }).first().click(); await page.waitForTimeout(1500);
  assert.equal((await space(page)).office.obj.text, 'เปิดสาขาที่สาม'); assert.deepEqual([ai.asked.length, await credits(a), await jobs(), (await work(page)).length], [0, had, 0, 0]); assert.deepEqual(d.errors, []); await d.ctx.close();
});
test('สั่งงาน: กดซ้ำได้งานเดียว เริ่มเอง รีเฟรชไม่ซ้ำ · แก้ Objective กลางทางงานเดิมไม่หาย · เสร็จแล้วถามครั้งเดียว ไม่เริ่มเอง', async () => {
  const d = await device(a), { page } = d, had = await credits(a); ai.hold = true; const f = await compose(page, 'เขียนโพสต์เปิดตัวเมนูใหม่ 3 แบบ'); await f.getByRole('button', { name: '+ รายละเอียดเพิ่ม' }).click(); await f.getByLabel('รูปแบบผลงาน').fill('ตาราง'); await shot(page, 'order-form');
  await f.getByRole('button', { name: /เริ่มงาน · 16 credits/ }).dblclick(); await until(async () => (await work(page))[0]?.phase === 'run', 'งานเริ่ม'); assert.equal((await work(page)).length, 1, 'แผนกเดียว งานเดียว'); assert.equal(await credits(a), had - 16);
  await d.open(); await d.open(); assert.deepEqual(ai.asked.map((x) => x.kind), ['plan', 'run']); assert.match(ai.asked[0].raw, /รูปแบบผลงาน: ตาราง/); assert.match(ai.asked[0].raw, /เปิดสาขาที่สาม/);
  await page.getByRole('button', { name: /กดเพื่อดูหรือแก้/ }).click(); await page.getByRole('button', { name: 'ปิดเป้าหมายนี้' }).click(); assert.equal((await space(page)).office.obj, null); assert.equal((await work(page))[0].phase, 'run'); await page.getByRole('button', { name: '‹ แผง' }).click(); await shot(page, 'order-running');
  release(); await d.open(); await until(async () => (await work(page))[0]?.phase === 'done', 'งานเสร็จ'); const s = await space(page); assert.ok(s.assets.some((x: any) => /เขียนโพสต์/.test(x.name) && x.body.length)); assert.equal((await work(page))[0].goal.main, 'เปิดสาขาที่สาม');
  const ask = page.getByRole('status', { name: 'งานเสร็จแล้ว' }); await ask.waitFor(); await shot(page, 'follow-up'); const n = ai.asked.length; await ask.getByRole('button', { name: 'ไว้ก่อน' }).click(); await page.waitForTimeout(2500); await d.open(); assert.equal(await ask.count(), 0, 'ไม่ถามซ้ำหลังรีเฟรช'); assert.deepEqual([ai.asked.length, await credits(a)], [n, had - 16]); assert.deepEqual(d.errors, []); await d.ctx.close();
});
test('คำสั่งไม่ชัด: หยุดถามก่อน ยังไม่หักค่าทำงาน ตอบแล้วเริ่ม · หลายแผนกได้งานแยกกัน · สั่งรายตัวได้', async () => {
  const d = await device(a), { page } = d; let had = await credits(a); ai.ctas = ['อยากได้เป็นรูปแบบไหน']; const f = await compose(page, 'ทำรายงาน'); await f.getByRole('button', { name: /เริ่มงาน/ }).click(); await until(async () => (await work(page))[0]?.phase === 'ask', 'ถามกลับ'); assert.equal(await credits(a), had - 1); await d.open(); assert.equal(await credits(a), had - 1);
  await page.getByRole('button', { name: '‹ แผง' }).click(); await page.getByRole('complementary').getByRole('button', { name: /รอคำตอบคุณ/ }).first().click(); const box = page.getByRole('complementary'); await box.getByLabel('อยากได้เป็นรูปแบบไหน').fill('ตารางหนึ่งหน้า'); await shot(page, 'question'); ai.ctas = []; await box.getByRole('button', { name: /ส่งคำตอบและเริ่มงาน/ }).click(); await until(async () => (await work(page))[0]?.phase === 'done', 'ทำต่อจนเสร็จ', 45_000); assert.match(ai.asked.at(-2)!.raw, /ตารางหนึ่งหน้า/); assert.equal(await credits(a), had - 17); await shot(page, 'done');
  had = await credits(a); await box.getByRole('button', { name: 'ซ่อนแผง' }).click(); const two = await compose(page, 'สรุปแผนเดือนหน้า', 2), mineOf = async () => (await work(page)).filter((x) => x.text === 'สรุปแผนเดือนหน้า'); await two.getByRole('button', { name: /เริ่มงาน · 32 credits/ }).click(); await until(async () => (await mineOf()).length === 2, 'งานครบทุกแผนก'); assert.equal(new Set((await mineOf()).map((x) => x.room)).size, 2); await until(async () => await credits(a) === had - 32, 'หักครบ'); assert.equal(ai.asked.slice(-4).filter((x) => /ส่งให้แผนก .+ แล้วด้วย/.test(x.raw)).length, 4, 'ทั้งแผนและงานของสองแผนกรู้ว่ามีอีกแผนก');
  had = await credits(a); await page.getByRole('button', { name: '+ สั่งงาน', exact: true }).click(); const solo = page.getByRole('region', { name: 'สั่งงาน', exact: true }); await solo.getByLabel('คำสั่งงาน').fill('ร่างอีเมล'); await solo.getByLabel('ส่งตรงถึง Agent').selectOption({ index: 1 }); await solo.getByRole('button', { name: /เริ่มงาน/ }).click(); await until(async () => (await work(page))[0]?.agent && (await work(page))[0].phase !== 'outline', 'งานรายตัว'); assert.equal((await work(page)).filter((x) => x.text === 'ร่างอีเมล').length, 1); assert.equal(await credits(a), had - 16);
  // เริ่มเลยโดยไม่ตอบ: ไม่วางแผนซ้ำ และ Claude รู้ว่าคนเลือกข้าม
  had = await credits(a); ai.ctas = ['ขนาดเท่าไร']; const skip = await compose(page, 'ออกแบบโปสเตอร์'); await skip.getByRole('button', { name: /เริ่มงาน/ }).click(); const poster = async () => (await work(page)).find((x) => x.text === 'ออกแบบโปสเตอร์'); await until(async () => (await poster())?.phase === 'ask', 'ถามเรื่องโปสเตอร์');
  await page.getByRole('button', { name: '‹ แผง' }).click(); await box.getByRole('button', { name: 'ปิด', exact: true }).click(); await box.getByRole('button', { name: /รอคำตอบคุณ/ }).first().click(); await box.getByRole('button', { name: /เริ่มเลยด้วยข้อมูลที่มี/ }).click(); await until(async () => (await poster())?.phase === 'done', 'เริ่มเลยจนเสร็จ', 45_000); assert.match(ai.asked.at(-1)!.raw, /เลือกให้เริ่มเลย/); assert.match(ai.asked.at(-1)!.raw, /ขนาดเท่าไร/); assert.equal(await credits(a), had - 16); ai.ctas = [];
  // เครื่องอื่นเห็นงานชุดเดียวกัน
  await until(async () => { const s = (await call(a.cookie, 'GET', '/api/state')).body.data.spaces[a.ws], here = await work(page); return here.length === 6 && here.every((x) => s.work[x.oid]?.phase === x.phase); }, 'ซิงก์ถึง server'); assert.deepEqual(d.errors, []); await d.ctx.close();
});
test('ดูอย่างเดียว: ไม่มีปุ่มสั่งงานและแก้ Objective แต่เปิดดูงานได้', async () => {
  await call(a.cookie, 'PUT', '/api/members', { ws: a.ws, role: 'view' }); const code = (await db.query('select code from eco_party')).rows[0].code, j = await call(viewer.cookie, 'POST', '/api/party/join', { code }); assert.equal(j.status, 200, JSON.stringify(j.body)); viewer.ws = j.body.id;
  const n = ai.asked.length, d = await device(viewer), { page } = d; await until(async () => (await page.getByRole('button', { name: '+ สั่งงาน', exact: true }).count()) === 0, 'ซ่อนปุ่มสั่งงาน'); await page.getByRole('button', { name: 'ตั้ง Objective' }).click(); assert.equal(await page.getByLabel('เป้าหมายหลัก').count(), 0); await page.getByRole('button', { name: '‹ แผง' }).click(); await page.getByRole('complementary').getByRole('button', { name: /เสร็จแล้ว/ }).first().click(); await page.getByText('คำสั่งงาน ·').waitFor(); await shot(page, 'viewer'); assert.equal(ai.asked.length, n); assert.deepEqual(d.errors, []); await d.ctx.close();
});
test('มือถือ: ตั้ง Objective สั่งงาน และเปิดงานได้ ไม่ล้นจอ', async () => {
  const pw = createRequire(import.meta.url)('playwright'), d = await device(a, { ...pw.devices['iPhone 13'], defaultBrowserType: undefined }), { page } = d; await page.getByRole('button', { name: 'ตั้ง Objective' }).tap(); await page.getByLabel('เป้าหมายหลัก').fill('เพิ่มยอดขายหน้าร้าน'); await shot(page, 'm-objective'); await page.getByRole('button', { name: 'บันทึก Objective' }).tap(); await page.waitForTimeout(800); await shot(page, 'm-office');
  const f = await compose(page, 'คิดโปรวันจันทร์'); await shot(page, 'm-order'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'ไม่เลื่อนข้าง'); await f.getByRole('button', { name: /เริ่มงาน/ }).tap(); await until(async () => (await work(page))[0]?.text === 'คิดโปรวันจันทร์', 'งานเข้า'); await page.getByRole('button', { name: '‹ แผง' }).tap(); await page.getByRole('complementary').getByRole('button', { name: /คิดโปรวันจันทร์/ }).first().tap(); await page.waitForTimeout(500); await shot(page, 'm-task'); assert.deepEqual(d.errors, []); await d.ctx.close();
});
test('ข้อมูลก่อนอัปเดต: Objective ข้ามวันยังอยู่ งานที่รออนุมัติยังอนุมัติได้ เปลี่ยนเป้าหมายแล้วไม่หาย และผลงานเดิมใน Library เปิดได้', async () => {
  const p = await person('old'), s = (await call(p.cookie, 'GET', '/api/state')).body, d0 = await device(p); await d0.page.waitForTimeout(2000); const v = await space(d0.page), room = v.office.maps[0].rooms.find((r: any) => r.kind === 'team').id; await d0.ctx.close();
  const now = (await call(p.cookie, 'GET', '/api/state')).body, data = { ...(now.data?.spaces?.[p.ws] ?? s.data.spaces[p.ws]), office: { ...v.office, obj: { id: 'oold', text: 'เป้าเดิมก่อนอัปเดต', date: '1 ธ.ค.', at: 1 } }, work: { [room]: { oid: 'oold', phase: 'review', n: 1, prompt: 'คำกำชับเดิม', files: [], at: 1, outline: { summary: 'โครงเดิม', steps: ['หนึ่ง'], ctas: ['ยืนยันงบ'], assign: [] } } },
    assets: [{ id: 'of-old', kind: 'template', name: 'ผลงานเก่า', prompt: 'x', parts: [], refs: [], outline: [], body: [{ t: 'หัวข้อเก่า', p: 'เนื้อหาเก่า', who: 'ทีม', ref: '' }], vers: [], cur: 0, ver: 1, gen: 1, client: '', folder: null, ai: 'done', at: 1 }, ...(now.data?.spaces?.[p.ws]?.assets ?? [])] };
  assert.deepEqual((await call(p.cookie, 'PUT', '/api/state', { spaces: { [p.ws]: { base: now.vers[p.ws], data } } })).body.conflicts, []);
  const had = await credits(p), d = await device(p), { page } = d; await page.getByRole('button', { name: /กดเพื่อดูหรือแก้/ }).click(); await page.getByLabel('เป้าหมายหลัก').fill('เป้าใหม่'); await page.getByRole('button', { name: 'บันทึก Objective' }).click(); assert.equal((await space(page)).work[room].text, 'เป้าเดิมก่อนอัปเดต'); assert.equal(await credits(p), had);
  await page.getByRole('button', { name: '‹ แผง' }).click(); const box = page.getByRole('complementary'); await box.getByRole('button', { name: /รอคุณอนุมัติ/ }).first().click(); await box.getByText('โครงเดิม').waitFor(); await shot(page, 'legacy'); await box.getByRole('button', { name: 'อนุมัติ เริ่มรันงาน' }).click(); await until(async () => (await space(page)).work[room].phase === 'done', 'งานเดิมเสร็จ'); assert.match(ai.asked.at(-1)!.raw, /เป้าเดิมก่อนอัปเดต/); assert.equal(await credits(p), had - 15);
  await page.goto(base + '/library'); await page.getByText('ผลงานเก่า').first().click(); await page.getByText('เนื้อหาเก่า').first().waitFor(); assert.deepEqual(d.errors, []); await d.ctx.close();
});
