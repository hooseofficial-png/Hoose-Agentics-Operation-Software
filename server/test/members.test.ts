// สมาชิกจริง สิทธิ์จากลิงก์เชิญ สถานะออนไลน์ และ Agent จาก GHOLA ด้วย API key · ฐานข้อมูลจริงในเครื่อง · GHOLA เป็น server จำลองในเทสต์นี้เท่านั้น
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import pg from 'pg';
process.env.TOKEN_KEY = 'x'.repeat(40);
const { beat, team, setLink, setRole, out, peek } = await import('../src/members.ts'), { addKey, dropKey, askAgent } = await import('../src/agentkeys.ts');
const { newSpace, joinSpace, saveState, loadState } = await import('../src/state.ts'), { spaceOf } = await import('../src/space.ts'), { putFile, delFile } = await import('../src/files.ts'), { brief, start } = await import('../src/office.ts'), { drop } = await import('../src/outcomes.ts');
const base = process.env.TEST_DATABASE_URL ?? '', name = 'members_test_' + process.pid; let root: pg.Pool, db: pg.Pool, srv: Server, hits: any[] = [], reply: (key: string, method: string) => [number, any];
const env: any = {}, K = 'hoose_ag_' + 'A'.repeat(40), bad = (s: number, c?: string) => (e: any) => e.status === s && (!c || e.code === c);
const person = async (n = 'ทดสอบ') => { const id = randomUUID(); await db.query("insert into eco_accounts (id, plan, credits_left) values ($1,'plus',1000)", [id]); await db.query("insert into eco_users (id, email, name, pass_hash) values ($1,$2,$3,'x')", [id, id + '@secret.co', n]); return id; };
const pair = async (role: 'edit' | 'view') => { const a = await person('เจ้าของ'), b = await person('สมาชิก'); await newSpace(db, a, 'w1', 'ทีมเรา', 'ทีม'); const l = (await setLink(db, a, { ws: 'w1', role })).link!; return { a, b, code: l.code, p: (await joinSpace(db, b, l.code)).id }; };
before(async () => {
  assert.match(base, /localhost|127\.0\.0\.1/); root = new pg.Pool({ connectionString: base }); await root.query('create database ' + name); const u = new URL(base); u.pathname = '/' + name; db = new pg.Pool({ connectionString: u.toString() });
  for (const f of ['001_ai_credits', '003_app', '004_sources', '005_oauth', '006_party', '007_ai_result', '010_files_guard', '011_auth', '012_office', '014_workspace_map', '015_office_jobs', '016_outcomes', '017_sandbox_outcomes', '021_members', '021_members']) await db.query(readFileSync(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'));
  srv = createServer((q, r) => { let t = ''; q.on('data', (c) => t += c).on('end', () => { hits.push({ m: q.method, key: q.headers.authorization, body: t }); const [s, b] = reply(q.headers.authorization ?? '', q.method!); r.writeHead(s, { 'content-type': 'application/json' }).end(JSON.stringify(b)); }); }); await new Promise<void>((f) => srv.listen(0, '127.0.0.1', f)); env.AGENT_API_URL = 'http://127.0.0.1:' + (srv.address() as any).port + '/agent';
});
after(async () => { srv.close(); await db.end(); await root.query('drop database ' + name); await root.end(); });

test('021: เปิด RLS และสิทธิ์มีแค่ edit กับ view', async () => { assert.equal((await db.query("select count(*)::int n from pg_class where relname in ('eco_presence','eco_agent_keys') and relrowsecurity")).rows[0].n, 2); const a = await person(); await assert.rejects(db.query("insert into eco_party (code, owner_id, space_id, role) values ('BADBAD',$1,'x','owner')", [a])); });
test('ลิงก์เชิญ: เจ้าของเท่านั้น สิทธิ์ตามลิงก์ ออกลิงก์ใหม่แล้วลิงก์เดิมใช้ไม่ได้', async () => {
  const { a, b, code, p } = await pair('view'); assert.match(code, /^[A-Z2-9]{8}$/); const t = await team(db, b, p); assert.deepEqual([t.role, 'link' in t, t.members.map((m) => [m.name, m.role])], ['view', false, [['เจ้าของ', 'owner'], ['สมาชิก', 'view']]]); assert.doesNotMatch(JSON.stringify(t), new RegExp(a + '|' + b + '|secret'));
  await assert.rejects(setLink(db, b, { ws: p, role: 'edit' }), bad(403, 'owner')); await assert.rejects(setRole(db, b, { ws: p, member: t.id, role: 'edit' }), bad(403, 'owner')); await assert.rejects(setLink(db, a, { ws: 'w1', role: 'owner' }), bad(400, 'role'));
  const same = (await setLink(db, a, { ws: 'w1', role: 'edit' })).link!; assert.deepEqual(same, { code, role: 'edit' }); const x = await person(); assert.deepEqual(await peek(db, x, code), { name: 'ทีมเรา', owner: 'เจ้าของ', role: 'edit', own: false, already: false });
  const neu = (await setLink(db, a, { ws: 'w1', role: 'edit', fresh: true })).link!; assert.notEqual(neu.code, code); await assert.rejects(joinSpace(db, x, code), bad(404)); await assert.rejects(peek(db, x, code), bad(404)); await assert.rejects(team(db, x, p), bad(404));
});
test('สถานะ: เห็นเฉพาะคนที่เปิดหน้าอยู่จริง และหายเองเมื่อปิด', async () => {
  const { a, b, p } = await pair('edit'); await beat(db, b, { ws: p, page: 'Structure' }); const t = await beat(db, a, { ws: 'w1', page: 'Main' }); assert.deepEqual(t.members.map((m) => [m.online, m.page]), [[true, 'Main'], [true, 'Structure']]); assert.equal(t.id, 'me');
  await db.query("update eco_presence set seen_at = now() - interval '1 minute' where account_id = $1", [b]); assert.deepEqual((await team(db, a, 'w1')).members.map((m) => [m.online, m.page]), [[true, 'Main'], [false, '']]); await assert.rejects(beat(db, a, { ws: 'w1', page: '<b>' }), bad(400)); await assert.rejects(beat(db, await person(), { ws: p, page: 'Main' }), bad(404));
});
test('ดูอย่างเดียว: server ไม่รับการแก้ ไฟล์ และการสั่งงาน · เปลี่ยนเป็นแก้ไขได้แล้วทำได้', async () => {
  const { a, b, p } = await pair('view'), v = (await loadState(db, b)).shared[0].ver, put = () => saveState(db, b, { spaces: { [p]: { base: v, data: { hacked: 1 } } } });
  const r = await put(); assert.deepEqual([r.conflicts[0].view, r.conflicts[0].data.hacked, r.vers[p]], [true, undefined, undefined]); assert.equal((await loadState(db, a)).data!.spaces.w1.hacked, undefined);
  const f = await putFile(db, a, 'w1', 'a.txt', Buffer.from('สวัสดี')); await assert.rejects(putFile(db, b, p, 'b.txt', Buffer.from('x')), bad(403, 'view')); await assert.rejects(delFile(db, b, f.id), bad(404)); await assert.rejects(drop(db, b, p, 'as1'), bad(403, 'view')); await assert.rejects(addKey(db, env, b, { ws: p, key: K }), bad(403, 'view'));
  await assert.rejects(brief(db as any, env, b, { ws: p, requestId: 'room-ab-1', objective: 'x', room: { name: 'A' }, agents: [{ key: 'pm', name: 'PM' }] }), bad(403, 'view'));
  const id = (await team(db, b, p)).id; await setRole(db, a, { ws: 'w1', member: id, role: 'edit' }); assert.equal((await put()).conflicts.length, 0); assert.equal((await loadState(db, a)).data!.spaces.w1.hacked, 1); assert.equal((await delFile(db, b, f.id)).ok, true);
});
test('เอาออก: คนนั้นเข้าไม่ได้ทันที และลิงก์เดิมใช้กลับมาไม่ได้ · สมาชิกออกเองได้ แต่ไล่คนอื่นไม่ได้', async () => {
  const { a, b, code, p } = await pair('edit'), c = await person('คนที่สาม'); await joinSpace(db, c, code); const ib = (await team(db, b, p)).id, ic = (await team(db, c, p)).id; await assert.rejects(out(db, b, p, ic), bad(403)); await assert.rejects(out(db, b, p, 'me'), bad(404)); await assert.rejects(out(db, a, 'w1', 'u000'), bad(404));
  assert.deepEqual(await out(db, c, p, ic), { left: true }); const t: any = await out(db, a, 'w1', ib); assert.equal(t.members.length, 1); assert.notEqual(t.link.code, code); await assert.rejects(spaceOf(db, b, p), bad(404)); await assert.rejects(joinSpace(db, b, code), bad(404));
});
test('Import: รับเฉพาะ key ของ GHOLA ตรวจกับ GHOLA จริงก่อน และไม่คืน key', async () => {
  const { a, b, p } = await pair('edit'); reply = () => [200, { name: 'นักวิเคราะห์', ver: 3, functions: ['chat', 'draft', 'แปลก'] }]; hits = [];
  for (const k of ['', 'sk-ant-xxx', 'hoose_pk_' + 'A'.repeat(40), K + 'B']) await assert.rejects(addKey(db, env, a, { ws: 'w1', key: k }), bad(400, 'key')); assert.equal(hits.length, 0);
  const r = await addKey(db, env, b, { ws: p, key: K }); assert.deepEqual([r.name, r.ver, r.tail, r.can], ['นักวิเคราะห์', 3, 'AAAA', ['ตอบคำถาม', 'ร่างงาน']]); assert.equal(hits[0].key, 'Bearer ' + K); assert.doesNotMatch(JSON.stringify([r, (await db.query('select * from eco_agent_keys')).rows]), new RegExp(K)); await assert.rejects(addKey(db, env, a, { ws: 'w1', key: K }), bad(409, 'exists'));
  const x = await person(); await newSpace(db, x, 'w1', 'อื่น', 'ทีม'); await assert.rejects(dropKey(db, x, 'w1', r.id), bad(404)); await assert.rejects(askAgent(db, env, await spaceOf(db, x, 'w1'), r.id, 'x'), bad(409)); await dropKey(db, a, 'w1', r.id); assert.equal((await db.query('select 1 from eco_agent_keys')).rowCount, 0);
  reply = () => [401, { error: 'key ไม่ถูกต้อง' }]; await assert.rejects(addKey(db, env, a, { ws: 'w1', key: K }), bad(400, 'agent')); reply = () => [403, { error: 'agent นี้ปิดใช้งานอยู่' }]; await assert.rejects(addKey(db, env, a, { ws: 'w1', key: K }), bad(403)); await assert.rejects(addKey(db, { AGENT_API_URL: 'http://127.0.0.1:1/' }, a, { ws: 'w1', key: K }), bad(502));
});
test('ออฟฟิศ: Agent จาก GHOLA ตอบไม่ได้ = ไม่เริ่มงาน ไม่หัก credits ห้องกดใหม่ได้', async () => {
  const { a } = await pair('edit'); reply = () => [200, { name: 'นักวิเคราะห์', ver: 1, functions: [] }]; const k = await addKey(db, env, a, { ws: 'w1', key: K }); hits = []; reply = () => [502, { error: 'AI ไม่ว่าง' }];
  const b = { ws: 'w1', requestId: 'room-zz-1', objective: 'ขายให้ได้ 10 เจ้า', room: { name: 'ขาย' }, agents: [{ key: 'a:1', name: 'นักวิเคราะห์', link: k.id }], outline: { steps: ['หาลูกค้า'], assign: [{ key: 'a:1', task: 'วิเคราะห์ตลาด' }] } };
  await assert.rejects(start(db as any, env, a, b), bad(502, 'agent')); assert.match(hits[0].body, /วิเคราะห์ตลาด/); assert.equal((await db.query("select 1 from eco_office_jobs where job_key = 'room-zz-1'")).rowCount, 0); assert.equal((await db.query('select credits_left from eco_accounts where id = $1', [a])).rows[0].credits_left, 1000);
});

test('คำตอบที่มียอดส่วนตัวไม่ตามไปถึงสมาชิก ทั้งของเดิมและที่มาถึงหลังเชิญ', async () => {
  const a = await person('เจ้าของ'), b = await person('สมาชิก'); await newSpace(db, a, 'w1', 'ทีมเรา', 'ทีม');
  const chat = (...t: string[]) => ({ chat: { open: true, msgs: t.map((x) => ({ me: false, text: x, ...(x.startsWith('ลับ') ? { priv: true } : {}) })) } });
  const mine = (await loadState(db, a)).vers.w1; await saveState(db, a, { spaces: { w1: { base: mine, data: chat('สวัสดี', 'ลับ 1') } } });
  const code = (await setLink(db, a, { ws: 'w1', role: 'edit' })).link!.code; await joinSpace(db, b, code);
  const texts = async () => (await loadState(db, b)).shared[0].data.chat.msgs.map((m: any) => m.text);
  assert.deepEqual(await texts(), ['สวัสดี']);
  const v = (await loadState(db, a)).vers.w1; await saveState(db, a, { spaces: { w1: { base: v, data: chat('สวัสดี', 'ใหม่', 'ลับ 2') } } });
  assert.deepEqual(await texts(), ['สวัสดี', 'ใหม่']);
});
