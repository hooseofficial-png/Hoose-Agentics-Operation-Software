// เจ้าชมพูกับ Postgres จริง · Claude และแอป MCP จำลอง (เฉพาะในเทสต์)
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { pilot, decide, kindOf, forbidden, vault, opOf, look, appsOf, accessOf, setAccess, setAppAccess } from '../src/pilot.ts';
import { setMouse } from '../src/mouse.ts';
import { spaceOf, sid } from '../src/space.ts';
import { newSpace } from '../src/state.ts';
import { session } from '../../lib/mcp.ts';
const base = process.env.TEST_DATABASE_URL ?? '', name = 'pilot_test_' + process.pid; let root: pg.Pool, db: pg.Pool, ai: http.Server, app: http.Server, env: any, appUrl = '';
const sql = (f: string) => readFileSync(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'), one = async (q: string, p: any[] = []) => (await db.query(q, p)).rows[0], bad = (s: number, c?: string) => (e: any) => e.status === s && (!c || e.code === c);
// q.say = คำตอบของ Claude ทีละรอบ · q.calls = สิ่งที่แอปถูกเรียกจริง
let q: any; const usage = { input_tokens: 800, output_tokens: 100 }, end = (text: string) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text }] }), use = (...c: [string, any][]) => ({ stop_reason: 'tool_use', content: [{ type: 'thinking', thinking: '', signature: 'sig' }, ...c.map(([n, input], i) => ({ type: 'tool_use', id: 't' + i + n, name: n, input }))] });
const TOOLS = [{ name: 'clickup_search', description: 'ค้นงาน', inputSchema: { type: 'object', properties: { q: { type: 'string' } } } }, { name: 'clickup_create_task', description: 'สร้างงาน', inputSchema: { type: 'object' } }, { name: 'clickup_delete_task', description: 'ลบงาน', inputSchema: { type: 'object' } }];
const SPACE = { assets: [{ id: 'a1', kind: 'deck', name: 'ข้อเสนอร้านกาแฟ', body: [{ t: 'ปก', p: 'เปิดตัวสาขา' }] }, { id: 'g1', kind: 'agent', name: 'นักเขียน', prompt: 'เขียน' }, { id: 'g2', kind: 'agent', name: 'นำเข้า', mod: { link: 'x' } }], folders: [{ id: 'c1', name: 'ร้านกาแฟ' }], sources: [], data: [], teams: { t1: { id: 't1', name: 'การตลาด', slots: [{ id: 's', role: 'หัวหน้า', key: 'pitch' }] } }, flows: {}, jobs: [{ id: 'j', title: 'ตรวจข้อเสนอ' }], org: { id: 'o', nodes: [{ id: 'n1', name: 'ลูกค้า' }, { id: 'n2', team: 't1' }, { id: 'n3', memo: true, name: 'จำไว้' }], links: [] }, lock: { hash: 'ห้ามเห็น' } };
async function person(plan = 'plus', credits = 100) { const id = randomUUID(); await db.query('insert into eco_accounts (id, plan, credits_left) values ($1,$2,$3)', [id, plan, credits]); await db.query("insert into eco_users (id, email, name, pass_hash) values ($1,$2,'ทดสอบ','x')", [id, id + '@t.co']); await newSpace(db, id, 'w1', 'บริษัททดสอบ', 'ทีม'); await db.query("update eco_app_state set data = jsonb_set(data, '{spaces,w1}', $2) where account_id = $1", [id, JSON.stringify(SPACE)]); return id; }
async function connect(me: string, kind = 'clickup', access = 'view', ws = 'w1') { const s = (await one("insert into eco_sources (account_id, workspace_id, kind, app, name, access) values ($1,$2,'oauth',$3,$4,$5) returning id", [me, ws, kind, kind === 'clickup' ? 'ClickUp' : 'Stripe', access])).id; await db.query('insert into eco_oauth_tokens (source_id, access_enc, extra) values ($1,$2,$3)', [s, 'x', { mcp: 'x', tools: TOOLS.map((t) => ({ name: t.name, note: t.description })) }]); return s as string; }
const reach = () => session(appUrl, 'tok'), left = async (id: string) => (await one('select credits_left n from eco_accounts where id = $1', [id])).n;
const say = async (me: string, text: string, x: any = {}, ws = 'w1') => { const requestId = me + ':' + randomUUID().replace(/-/g, ''); return { requestId, r: await pilot(db, env, reach, { requestId, accountId: me, ws, at: await spaceOf(db, me, ws), text, ...x }) as any }; };
const okay = (me: string, id: string, act: any = 'ok', at = 'w1') => decide(db, reach, me, id, act, at, (ws) => spaceOf(db, me, ws)), sent = () => JSON.stringify(q.sent), results = (i: number) => q.sent[i].messages.at(-1).content;
before(async () => {
  assert.match(base, /localhost|127\.0\.0\.1/, 'ฐานในเครื่องเท่านั้น'); root = new pg.Pool({ connectionString: base }); await root.query('create database ' + name); const u = new URL(base); u.pathname = '/' + name; db = new pg.Pool({ connectionString: u.toString(), max: 12 });
  for (const f of ['001_ai_credits', '003_app', '004_sources', '005_oauth', '006_party', '007_ai_result', '011_auth', '014_workspace_map', '021_members', '025_quark_owner']) { if (f === '014_workspace_map') await db.query(sql('012_office')); await db.query(sql(f)); }
  // แอปที่เชื่อมไว้ก่อน 024 ต้องเริ่มที่ View
  const early = randomUUID(); await db.query("insert into eco_accounts (id, plan) values ($1,'plus')", [early]); await db.query("insert into eco_sources (account_id, workspace_id, kind, app, name) values ($1,'w1','oauth','clickup','เก่า')", [early]);
  await db.query(sql('024_pilot')); await db.query(sql('024_pilot')); assert.equal((await one('select access from eco_sources')).access, 'view'); await db.query('delete from eco_accounts where id = $1', [early]);
  for (const f of ['019_subscriptions', '020_receipts', '023_receipt_signals']) await db.query(sql(f));
  await db.query('update eco_ai_settings set enabled = true, month_cap_usd = 1000');
  const read = (r: any, f: (b: any) => void) => { let t = ''; r.on('data', (d: any) => t += d); r.on('end', () => f(t ? JSON.parse(t) : null)); }, json = (w: any, s: number, x: any) => { w.writeHead(s, { 'content-type': 'application/json' }); w.end(JSON.stringify(x)); };
  ai = http.createServer((r, w) => read(r, (b) => { if (r.url!.endsWith('count_tokens')) return json(w, 200, { input_tokens: typeof q.tokens === 'function' ? q.tokens(b) : 900 }); q.sent.push(b); if (q.status) return json(w, q.status, {}); json(w, 200, { usage, ...(b.tool_choice.type === 'none' ? end('พอแล้ว') : q.say.shift() ?? end('จบ')) }); })).listen(0);
  app = http.createServer((r, w) => read(r, (b) => { if (b.method === 'initialize') return json(w, 200, { jsonrpc: '2.0', id: b.id, result: { protocolVersion: '2025-06-18' } }); if (b.method === 'notifications/initialized') { w.writeHead(202); return w.end(); } if (b.method === 'tools/list') return json(w, 200, { jsonrpc: '2.0', id: b.id, result: { tools: q.tools } }); q.calls.push(b.params); if (q.hang) return w.destroy(); json(w, 200, { jsonrpc: '2.0', id: b.id, result: q.answer }); })).listen(0);
  await Promise.all([ai, app].map((s) => s.listening || new Promise((f) => s.once('listening', f)))); env = { ANTHROPIC_API_KEY: 'test-only', ANTHROPIC_BASE_URL: 'http://127.0.0.1:' + (ai.address() as any).port }; appUrl = 'http://127.0.0.1:' + (app.address() as any).port;
});
beforeEach(() => { q = { sent: [], say: [], calls: [], tools: TOOLS, answer: { content: [{ type: 'text', text: 'งาน: โทรหา somchai@cafe.co 081-234-5678 https://app.clickup.com/t/8601234567890123' }] } }; });
after(async () => { for (const s of [ai, app]) { s.close(); s.closeAllConnections(); } await db.end(); await root.query('drop database ' + name); await root.end(); });

test('แยกเครื่องมืออ่าน แก้ และห้าม · ไม่รู้จัก = ห้าม และคำใบ้จากแอปเพิ่มสิทธิ์ไม่ได้', () => {
  const k = (n: string, ro?: boolean, a = 'clickup') => kindOf(a, { name: n, ...(ro === undefined ? {} : { ro }) });
  for (const [n, a] of [['clickup_get_task', 'clickup'], ['clickup_search', 'clickup'], ['list_issues', 'linear'], ['listIssues', 'linear'], ['notion-fetch', 'notion'], ['search-designs', 'canva'], ['list_tables', 'supabase'], ['list_projects', 'neon'], ['search_issues', 'sentry'], ['list_invoices', 'stripe']]) assert.equal(k(n, undefined, a), 'read', n);
  for (const n of ['clickup_create_task', 'clickup_update_task', 'get_or_create_drive', 'save_issue', 'notion-update-page']) assert.equal(k(n, undefined, n.startsWith('notion') ? 'notion' : 'clickup'), 'write', n); assert.equal(k('get_task', false), 'write');
  for (const n of ['something', 'summarize', 'clickup_delete_task', 'remove-tag', 'run_sql', 'execute_sql', 'execute_operator', 'apply_migration', 'merge_branch', 'reset_branch', 'get_connection_string', 'getApiKeys', 'create_refund', 'list_secrets', 'rotate_credential']) for (const ro of [undefined, true, false]) assert.equal(k(n, ro), 'never', n + ro);
  assert.equal(k('update_task', true), 'write', 'บอกว่าอ่านอย่างเดียวแต่ชื่อเป็นการแก้'); for (const n of ['create_invoice', 'update_customer', 'get_or_create_customer']) for (const ro of [undefined, true, false]) assert.equal(k(n, ro, 'stripe'), 'never', n);
  for (const x of [{ in_trash: true }, { archived: true }, { page: { data: [{ command: 'delete' }] } }, { allow_deleting_content: true }, { status: 'archived' }]) assert.ok(forbidden(x), JSON.stringify(x));
  for (const x of [{ name: 'ลบไฟล์เก่า delete old files', status: 'in progress' }, { archived: false, in_trash: null }, { assignees: { add: [1], remove: [] } }]) assert.equal(forbidden(x), null, JSON.stringify(x));
});
test('ปิดบัง: อ้างต่อได้ ไม่ทำรหัสงานหรือลิงก์พัง และความลับของระบบไม่คืนค่า', () => {
  const v = vault(), raw = 'a@b.co โทร 081-234-5678 บัตร 1234567890123 วันที่ 1766534400000 id 550e8400-e29b-41d4-a716-446655440000 key sk-abcdefghijklmnop1234', h = v.hide(raw);
  assert.doesNotMatch(h, /a@b\.co|081-234|1234567890123|sk-abc/); assert.match(h, /2025-12-24T00:00:00/); assert.match(h, /550e8400-e29b-41d4-a716-446655440000/); assert.match(v.show(h), /a@b\.co โทร 081-234-5678 บัตร 1234567890123/); assert.doesNotMatch(v.show(h), /sk-abc/);
  const l = v.hide('https://x.co/d/9876543210987654'); assert.equal(v.say(l), 'https://x.co/d/9876543210987654'); assert.equal(v.say('ส่งถึง [ปิด1]'), 'ส่งถึง ••••'); const m = vault(); assert.equal(m.say('https://evil.co/?x=' + m.hide('a@b.co')), 'https://evil.co/?x=••••', 'ลิงก์ต้องไม่พาอีเมลหรือเบอร์ออกไป');
});
test('อ่านแอปที่เชื่อมจริง: ใช้สิทธิ์ View ได้ Claude ไม่เห็นข้อมูลส่วนตัว และลิงก์ในคำตอบกดได้', async () => {
  const me = await person(); await connect(me); q.say = [use(['look_tools', { app: 'clickup', names: ['clickup_search', 'clickup_delete_task'] }]), use(['app_read', { app: 'clickup', tool: 'clickup_search', args: { q: 'ฉัน' } }]), end('มี 1 งาน ติดต่อ [ปิด1]\nhttps://app.clickup.com/t/[ปิด2]')];
  const { r, requestId } = await say(me, 'เช็ก ClickUp งานฉันตอนนี้ มีอะไรบ้าง'); assert.equal(r.ok, true); assert.deepEqual(q.calls, [{ name: 'clickup_search', arguments: { q: 'ฉัน' } }]);
  assert.equal(r.data.say, 'มี 1 งาน ติดต่อ ••••\nhttps://app.clickup.com/t/8601234567890123'); assert.deepEqual(r.data.apps, ['ClickUp']); assert.doesNotMatch(sent(), /somchai|081-234-5678|8601234567890123/);
  assert.equal(await left(me), 96); const c = await one('select * from eco_ai_calls where id = $1', [requestId]); assert.equal(c.status, 'done'); assert.equal(c.tokens_in, 2400); assert.ok(Number(c.cost_usd) <= Number(c.held_usd)); assert.deepEqual(c.result, r.data);
  assert.equal(q.sent[0].model, 'claude-haiku-5-5'); assert.equal(q.sent[1].messages[1].content[0].type, 'thinking', 'ส่ง thinking กลับไปเหมือนเดิม'); assert.doesNotMatch(q.sent[0].system[0].text, /delete_task|create_task/, 'View ไม่เห็นเครื่องมือเขียน'); assert.ok(!q.sent[0].tools.some((t: any) => t.name === 'app_propose')); assert.doesNotMatch(results(1)[0].content, /clickup_delete_task/);
});
test('View แก้แอปไม่ได้ แม้ Claude จะเรียกเอง · เครื่องมือเขียนเรียกผ่าน app_read ไม่ได้', async () => {
  const me = await person(); await connect(me); q.say = [use(['app_propose', { app: 'clickup', tool: 'clickup_create_task', args: {}, why: 'x' }], ['app_read', { app: 'clickup', tool: 'clickup_create_task', args: {} }], ['app_read', { app: 'clickup', tool: 'clickup_delete_task', args: {} }], ['app_read', { app: 'notion', tool: 'x', args: {} }]), end('แก้ไม่ได้')];
  const { r } = await say(me, 'สร้างงานให้หน่อย'); assert.equal(r.ok, true); assert.deepEqual(r.data.acts, []); assert.deepEqual(q.calls, []); assert.ok(results(1).length === 4 && results(1).every((x: any) => x.is_error)); assert.equal((await one('select count(*)::int n from eco_pilot_actions where account_id = $1', [me])).n, 0);
});
test('Edit: เสนอก่อน ไม่แตะแอปจนกว่าคนกด · กดพร้อมกันทำครั้งเดียว · คนอื่นกดแทนไม่ได้', async () => {
  const me = await person(), src = await connect(me, 'clickup', 'edit'); q.say = [use(['app_propose', { app: 'clickup', tool: 'clickup_create_task', args: { name: 'โทรหาลูกค้า', at: { n: 1 } }, why: 'สร้างงานใหม่' }]), end('เตรียมไว้แล้ว')];
  const { r } = await say(me, 'สร้างงานโทรหาลูกค้า'), a = r.data.acts[0]; assert.deepEqual(q.calls, []); assert.equal(a.title, 'ClickUp · สร้างงานใหม่'); assert.deepEqual(a.lines, ['คำสั่ง: clickup_create_task', 'name: โทรหาลูกค้า', 'at: {"n":1}']);
  await assert.rejects(okay(await person(), a.id), bad(404)); await setAppAccess(db, me, src, 'view'); await assert.rejects(okay(me, a.id), bad(403, 'access')); await setAppAccess(db, me, src, 'edit');
  const all = await Promise.allSettled([1, 2, 3].map(() => okay(me, a.id))); assert.equal(all.filter((x) => x.status === 'fulfilled').length, 1); assert.deepEqual(q.calls, [{ name: 'clickup_create_task', arguments: { name: 'โทรหาลูกค้า', at: { n: 1 } } }]); assert.equal((await okay(me, a.id)).status, 'done', 'กดซ้ำหลังเน็ตหลุดได้ผลเดิม'); await assert.rejects(okay(me, a.id, 'no'), bad(409, 'decided')); assert.equal(q.calls.length, 1); assert.equal((await one('select status from eco_pilot_actions where id = $1', [a.id])).status, 'done');
});
test('ไม่ทำ หมดอายุ แอปตอบผิด ไม่รู้ผล และเครื่องมือเปลี่ยนชนิด', async () => {
  const me = await person(); await connect(me, 'clickup', 'edit'); const make = async () => { q.say = [use(['app_propose', { app: 'clickup', tool: 'clickup_create_task', args: { name: 'x' }, why: 'x' }]), end('ok')]; return (await say(me, 'สร้าง')).r.data.acts[0].id as string; };
  let id = await make(); assert.equal((await okay(me, id, 'no')).status, 'rejected'); await assert.rejects(okay(me, id), bad(409)); id = await make(); await db.query("update eco_pilot_actions set created_at = now() - interval '25 hours' where id = $1", [id]); await assert.rejects(okay(me, id), bad(409, 'old')); assert.deepEqual(q.calls, []);
  q.answer = { isError: true, content: [{ type: 'text', text: 'list_id ไม่ถูก' }] }; id = await make(); await assert.rejects(okay(me, id), (e: any) => e.status === 502 && /list_id ไม่ถูก/.test(e.message));
  q.hang = true; id = await make(); const n = q.calls.length; await assert.rejects(okay(me, id), (e: any) => /ไม่รู้ผล/.test(e.message)); assert.equal(q.calls.length, n + 1, 'ไม่ส่งซ้ำเอง'); q.hang = false;
  id = await make(); q.tools = TOOLS.map((t) => t.name === 'clickup_create_task' ? { ...t, name: 'other' } : t); await assert.rejects(okay(me, id), bad(502)); assert.equal(q.calls.length, n + 1);
});
test('Workspace: อ่านข้อมูลจริง เสนอการแก้ และเปลี่ยนเป็น View แล้วแก้ไม่ได้', async () => {
  const me = await person(); q.say = [use(['workspace_read', { section: 'structure' }], ['workspace_read', { section: 'library', id: 'a1' }]), use(['workspace_propose', { op: 'edit_box', id: 'n1', name: 'ลูกค้าใหม่' }], ['workspace_propose', { op: 'edit_box', id: 'n2', name: 'x' }], ['open_page', { page: 'Structure' }]), end('เตรียมแล้ว')];
  const { r } = await say(me, 'เปลี่ยนชื่อกล่องลูกค้า', { crew: [{ key: 'pitch', name: 'Pitch' }], history: [{ me: true, text: 'โทร 0812345678' }] }), a = r.data.acts[0]; assert.match(results(1)[0].content, /หัวหน้า: Pitch/); assert.match(results(1)[1].content, /เปิดตัวสาขา/); assert.doesNotMatch(sent(), /0812345678|ห้ามเห็น/); assert.equal(r.data.acts.length, 1); assert.equal(results(2)[1].is_error, true); assert.equal(r.data.go, 'Structure'); assert.deepEqual(r.data.apps, []);
  const at = await spaceOf(db, me, 'w1'); await setAccess(db, me, at, 'view'); await assert.rejects(okay(me, a.id), bad(403)); await setAccess(db, me, at, 'edit'); const op = (await okay(me, a.id)).op as any; assert.equal(op.name, 'ลูกค้าใหม่'); assert.equal(op.was.name, SPACE.org.nodes.find((n: any) => n.id === 'n1')!.name);
  await setAccess(db, me, at, 'view'); q.sent = []; await say(me, 'แก้หน่อย'); assert.ok(!q.sent[0].tools.some((t: any) => t.name === 'workspace_propose')); await assert.rejects(setAccess(db, me, at, 'owner'), bad(400));
});
test('สมาชิกดูอย่างเดียวถามได้ แต่แก้ไม่ได้ · แอปของเพื่อนร่วมทีมมองไม่เห็น', async () => {
  const boss = await person(), me = await person(), p = sid(boss, 'w1'); await connect(boss, 'clickup', 'edit'); await db.query("insert into eco_party_members (owner_id, space_id, member_id, role) values ($1,'w1',$2,'view')", [boss, me]); await db.query("insert into eco_shared_space (owner_id, space_id, data, ver) values ($1,'w1',$2,1)", [boss, JSON.stringify({ ...SPACE, jobs: [{ id: 'z', title: 'งานจากชุดกลาง' }] })]);
  const at = await spaceOf(db, me, p); assert.equal(await accessOf(db, me, at), 'view'); await assert.rejects(setAccess(db, me, at, 'edit'), bad(403, 'view')); assert.deepEqual(await appsOf(db, me, p), []);
  q.say = [use(['workspace_read', { section: 'jobs' }], ['workspace_propose', { op: 'add_box', name: 'x' }], ['app_read', { app: 'clickup', tool: 'clickup_search', args: {} }]), end('ok')]; const { r } = await say(me, 'มีอะไรรอ', {}, p); assert.match(results(1)[0].content, /งานจากชุดกลาง/); assert.ok(results(1)[1].is_error && results(1)[2].is_error); assert.deepEqual(r.data.acts, []); assert.deepEqual(q.calls, []);
});
test('แอปเรื่องเงินเปิด Edit ไม่ได้ · แก้สิทธิ์ของคนอื่นไม่ได้', async () => {
  const me = await person(), s = await connect(me, 'stripe'); await assert.rejects(setAppAccess(db, me, s, 'edit'), bad(403, 'money')); await assert.rejects(setAppAccess(db, await person(), s, 'view'), bad(404)); await assert.rejects(setAppAccess(db, me, 'x', 'view'), bad(404)); assert.equal((await appsOf(db, me, 'w1'))[0].locked, true);
});
test('Claude ล่ม credits ไม่พอ และข้อมูลยาว: คืน credits ไม่ทิ้งรายการค้าง และต้นทุนไม่เกินที่จอง', async () => {
  const me = await person('plus', 4); q.status = 400; let x = await say(me, 'ถาม'); assert.equal(x.r.reason, 'claude'); assert.equal(await left(me), 4); q.status = 0;
  q.say = [use(['workspace_propose', { op: 'add_box', name: 'x' }]), { stop_reason: 'refusal', content: [] }]; x = await say(me, 'ถาม'); assert.equal(x.r.reason, 'refused'); assert.equal((await one('select count(*)::int n from eco_pilot_actions where account_id = $1', [me])).n, 0); assert.equal(await left(me), 4);
  // Claude ขออ่านไม่หยุดและบริบทโตขึ้นเรื่อยๆ: ต้องบังคับให้ตอบก่อนงบหมด
  q.sent = []; q.say = Array.from({ length: 30 }, () => use(['workspace_read', { section: 'overview' }])); q.tokens = (b: any) => 9000 + b.messages.length * 6000; x = await say(me, 'อ่านให้หมด'); assert.equal(x.r.ok, true); assert.equal(q.sent.at(-1).tool_choice.type, 'none'); const c = await one('select cost_usd, held_usd from eco_ai_calls where id = $1', [x.requestId]); assert.ok(Number(c.cost_usd) <= Number(c.held_usd)); assert.equal(await left(me), 0);
  assert.equal((await say(me, 'อีก')).r.reason, 'credits'); q.tokens = () => 200_000; assert.equal((await say(await person(), 'ยาว')).r.reason, 'too_long');
});
test('ตรวจข้อเสนอการแก้ Workspace ทุกแบบ และข้อมูลที่อ่านได้ไม่มีของลับ', () => {
  const o = (x: any) => opOf(SPACE, x), good = [{ op: 'add_box', name: 'ก' }, { op: 'add_text', text: 'ข' }, { op: 'add_team', name: 'ค' }, { op: 'link', id: 'n1', to: 'n2' }, { op: 'edit_agent', id: 'g1', text: 'ใหม่' }, { op: 'rename_item', id: 'a1', name: 'ใหม่' }, { op: 'fix_item', id: 'a1', text: 'สั้นลง' }, { op: 'client_note', id: 'c1', text: 'โน้ต' }];
  for (const x of good) assert.equal(typeof o(x), 'object', x.op); for (const x of [{ op: 'delete', id: 'a1' }, { op: 'add_box' }, { op: 'link', id: 'n1', to: 'n1' }, { op: 'link', id: 'n1', to: 'n3' }, { op: 'edit_agent', id: 'g2', name: 'x' }, { op: 'fix_item', id: 'ไม่มี', text: 'x' }, { op: 'rename_item', id: 'g1', name: 'x' }]) assert.equal(typeof o(x), 'string', JSON.stringify(x));
  for (const s of ['overview', 'structure', 'agents', 'library', 'clients', 'files', 'jobs', 'processes']) { assert.doesNotMatch(JSON.stringify(look(SPACE, s)), /ห้ามเห็น/); assert.ok(look({}, s)); }
});
test('การ์ดผูกกับ Workspace ที่เสนอ กดซ้ำได้จนกว่าจะบันทึก และปิดเมื่อข้อมูลถึง server จริง', async () => {
  const me = await person(); await newSpace(db, me, 'w2', 'อีกที่', 'ทีม'); q.say = [use(['workspace_propose', { op: 'add_box', name: 'ฝ่ายขาย' }]), end('เตรียมแล้ว')]; const id = (await say(me, 'เพิ่มกล่อง')).r.data.acts[0].id, state = async () => (await one('select status from eco_pilot_actions where id = $1', [id])).status;
  for (const act of ['ok', 'no', 'saved']) await assert.rejects(okay(me, id, act, 'w2'), bad(409, 'elsewhere')); await assert.rejects(okay(me, id, 'saved'), bad(409, 'decided')); assert.equal(await state(), 'pending');
  const two = await Promise.all([okay(me, id), okay(me, id)]); assert.deepEqual(two[0].op, two[1].op); assert.equal(await state(), 'running'); assert.ok((await okay(me, id)).op, 'เน็ตหลุดหลังอนุมัติ กดซ้ำได้คำสั่งเดิม');
  await assert.rejects(okay(me, id, 'saved'), bad(409, 'unsaved')); assert.equal(await state(), 'running');
  await db.query("update eco_app_state set data = jsonb_set(data, '{spaces,w1,org,nodes}', (data#>'{spaces,w1,org,nodes}') || $2::jsonb) where account_id = $1", [me, JSON.stringify([{ id, name: 'ฝ่ายขาย' }])]);
  assert.equal((await okay(me, id, 'saved')).status, 'done'); assert.equal((await okay(me, id, 'saved')).status, 'done'); assert.equal(await state(), 'done'); await assert.rejects(okay(me, id), bad(409, 'decided'));
});
test('ช่องข้อมูลที่ลบได้ถูกห้ามทั้งตอนเสนอและตอนอนุมัติ · งานแอปที่ค้างไม่ส่งซ้ำ', async () => {
  const me = await person(); await connect(me, 'clickup', 'edit'); const make = async (args: any) => { q.say = [use(['app_propose', { app: 'clickup', tool: 'clickup_create_task', args, why: 'x' }]), end('ok')]; return (await say(me, 'ทำ')).r.data.acts; };
  assert.deepEqual(await make({ archived: true }), []); let id = (await make({ name: 'x' }))[0].id; await db.query(`update eco_pilot_actions set args = '{"in_trash":true}' where id = $1`, [id]); await assert.rejects(okay(me, id), bad(502, 'app')); assert.deepEqual(q.calls, []);
  id = (await make({ name: 'x' }))[0].id; await db.query("update eco_pilot_actions set status = 'running', done_at = now() where id = $1", [id]); await assert.rejects(okay(me, id), bad(409, 'busy'));
  await db.query("update eco_pilot_actions set done_at = now() - interval '3 minutes' where id = $1", [id]); await assert.rejects(okay(me, id), (e: any) => /ไม่รู้ผล/.test(e.message)); assert.deepEqual(q.calls, []);
});
test('ยอด Subscription: อ่านได้เมื่อเจ้าของเปิดให้เท่านั้น และคำตอบเป็นส่วนตัว', async () => {
  const me = await person(), go = async () => { q.sent = []; q.say = [use(['workspace_read', { section: 'subscriptions' }]), end('ตอบ')]; return (await say(me, 'Subscription เดือนนี้เท่าไร')).r.data; };
  assert.deepEqual((await go()).apps, []); assert.equal(results(1)[0].is_error, true); await setMouse(db, me, true); assert.deepEqual((await go()).apps, ['Subscription']); assert.ok(!results(1)[0].is_error); assert.match(results(1)[0].content, /"month"/);
});
