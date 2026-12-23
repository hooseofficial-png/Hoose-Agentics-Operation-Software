import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import * as A from '../src/ghola/account.ts';
import { handle, handleKey, secret } from '../src/ghola/api.ts';

// บัญชีของ GHOLA และการซ้อมย้าย · ต้นทางเป็นฐานรูปแบบเดิม เปิดแบบอ่านอย่างเดียว ปลายทางเป็นฐาน GHOLA แยก · ข้อมูลจำลองทั้งหมด
const S0 = process.env.TEST_DATABASE_URL ?? '', T0 = process.env.GHOLA_TEST_DATABASE_URL ?? S0, tag = process.pid, env: A.GEnv = { SECRET: 's'.repeat(40), OWNER: 'boss@lab.test', ANTHROPIC_API_KEY: 'x' };
let sr: pg.Pool, tr: pg.Pool, src: pg.Pool, ro: pg.Pool, db: pg.Pool; const file = (f: string) => readFileSync(new URL('../sql/' + f + '.sql', import.meta.url), 'utf8'), sha = (t: string) => createHash('sha256').update(t).digest('hex');
const at = (b: string, n: string, x = {}) => { const u = new URL(b); u.pathname = '/' + n; return new pg.Pool({ connectionString: u.toString(), ...x }); }, err = (s: number, c?: string) => (e: any) => e.status === s && (!c || e.code === c), one = async (d: pg.Pool, q: string, p: any[] = []) => (await d.query(q, p)).rows[0];
before(async () => {
  for (const b of [S0, T0]) assert.match(b, /localhost|127\.0\.0\.1/, 'ฐานในเครื่องเท่านั้น'); sr = new pg.Pool({ connectionString: S0 }); tr = new pg.Pool({ connectionString: T0 }); await sr.query('create database old_' + tag); await tr.query('create database lab_' + tag);
  src = at(S0, 'old_' + tag); ro = at(S0, 'old_' + tag, { options: '-c default_transaction_read_only=on -c timezone=UTC' }); db = at(T0, 'lab_' + tag, { options: '-c timezone=Asia/Bangkok' });
  for (const f of ['001_ai_credits', '003_app', '008_quasar', '009_quasar_link']) await src.query(file(f));
  await db.query('create schema neon_auth; create table neon_auth.user (id int); insert into neon_auth.user values (7)'); for (const f of ['ghola/001_core', 'ghola/002_runtime_role', 'ghola/migrate/import', 'ghola/migrate/import']) await db.query(file(f));
});
after(async () => { for (const p of [src, ro, db]) await p.end(); await sr.query('drop database old_' + tag); await tr.query('drop database lab_' + tag); await sr.end(); await tr.end(); });

test('สมัคร ยืนยัน เข้า ออก: credits ครั้งเดียว และ session เก็บแค่ hash', async () => {
  const id = await A.signUp(db, env, { email: 'may.lab@gmail.com', name: 'เมย์', pw: 'password-1' }), t = await A.openSession(db, id); let u = await A.userBy(db, t); assert.deepEqual([u!.plan, u!.credits, u!.verified], ['free', 0, false]); assert.equal((await db.query('select 1 from qs_sessions where token_hash = $1', [t])).rowCount, 0);
  assert.equal((await A.verifyBy(db, env, await A.mint(db, id, 'verify'))).credits, 100); assert.equal((await A.verified(db, env, id)).credits, 0); const b = await A.signUp(db, env, { email: 'maylab+2@gmail.com', name: '', pw: 'password-1' }); assert.equal((await A.verified(db, env, b)).credits, 0);
  await assert.rejects(A.signUp(db, env, { email: 'May.Lab@gmail.com', name: '', pw: 'password-1' }), err(409)); assert.equal(await A.passIn(db, 'may.lab@gmail.com', 'password-1'), id); await A.closeSession(db, t); assert.equal(await A.userBy(db, t), null); assert.equal(await A.userBy(db, 'x'), null);
  for (const x of [{ email: 'bad', pw: 'password-1' }, { email: 'a@b.co', pw: 'short' }]) await assert.rejects(A.signUp(db, env, { name: '', ...x }), err(400));
});
test('ลืมรหัส ล็อก Google และโควตา', async () => {
  const id = await A.signUp(db, env, { email: 'x@lab.test', name: '', pw: 'password-1' }), t = await A.openSession(db, id); for (let i = 0; i < 5; i++) await assert.rejects(A.passIn(db, 'x@lab.test', 'nope-nope'), err(401)); await assert.rejects(A.passIn(db, 'x@lab.test', 'password-1'), err(429));
  const r = await A.mint(db, id, 'reset'); await assert.rejects(A.resetBy(db, env, r, 'short'), err(400)); await A.resetBy(db, env, r, 'password-2'); await assert.rejects(A.resetBy(db, env, r, 'password-3'), err(410)); assert.equal(await A.userBy(db, t), null); assert.equal(await A.passIn(db, 'X@lab.test', 'password-2'), id);
  const v = await A.signUp(db, env, { email: 'v@lab.test', name: '', pw: 'attacker-1' }); assert.equal(await A.googleIn(db, env, { email: 'v@lab.test', name: 'v' }), v); await assert.rejects(A.passIn(db, 'v@lab.test', 'attacker-1'), err(401)); const b = await A.googleIn(db, env, { email: 'boss@lab.test', name: 'b' }); assert.equal((await one(db, 'select plan from qs_accounts where id = $1', [b])).plan, 'owner');
  const l = await Promise.allSettled(Array.from({ length: 12 }, () => A.limit(db, env, 'k', '1.2.3.4', 5, 60))); assert.equal(l.filter((x) => x.status === 'fulfilled').length, 5); await db.query('update qs_settings set signup_open = false'); await assert.rejects(A.signUp(db, env, { email: 'n@lab.test', name: '', pw: 'password-1' }), err(403)); await db.query('update qs_settings set signup_open = true');
});

const key = secret(), revoked = secret(), page = secret(true); let boss = '', visitor = '', doc: any;
test('ซ้อมย้าย: ยอดและเนื้อหาตรงทุกตาราง รันซ้ำไม่ซ้ำแถว ตามแก้และลบ และต้นทางไม่ถูกแตะ', async () => {
  boss = randomUUID(); visitor = randomUUID(); const other = randomUUID(); for (const [id, p, n] of [[boss, 'owner', 0], [visitor, 'free', 77], [other, 'plus', 900]] as const) { await src.query('insert into eco_accounts (id, plan, credits_left) values ($1,$2,$3)', [id, p, n]); await src.query("insert into eco_users (id, email, name, pass_hash) values ($1,$2,'ชื่อลับ','hash-ลับ')", [id, id + '@old.co']); }
  await src.query("insert into qs_profiles (account_id, handle, look) values ($1,'เจ้าของ','{\"hat\":\"cap\"}'), ($2,'ผู้ชม','{}')", [boss, visitor]); for (const a of ['agentone', 'agenttwo']) await src.query("insert into qs_agents (id, account_id, name, kind, spec, lessons, ver, uses) values ($1,$2,'ตัวจริง','agent','{\"role\":\"ตอบ\",\"skills\":[\"chat\"]}','[\"บทเรียน\"]',7,4)", [a, boss]);
  await src.query("insert into qs_knowledge (id, agent_id, file_id, name, body) values ('know1','agentone','file1','คู่มือ','เนื้อหา \\ \"คำพูด\"\nบรรทัดใหม่')"); await src.query("insert into qs_datasets (id, account_id, name) values ('setone',$1,'ชุด')", [boss]); await src.query("insert into qs_dataset_rows values ('setone',0,'ก','ข',true),('setone',1,'ค','',false)"); await src.query("insert into qs_agent_datasets values ('agentone','setone',0)"); await src.query("insert into qs_codes (agent_id, name, code) values ('agentone','sum','return 1')");
  await src.query("insert into qs_train_runs (agent_id, depth, status, state, before, after, result, ended_at) values ('agentone','quick','done','{}',40,60,'{\"test\":4}',now())"); await src.query("insert into qs_public_agents (id, agent_id, account_id, spec) values ('agentone','agentone',$1,'{\"name\":\"x\"}')", [boss]); await src.query("insert into qs_reactions (account_id, public_id, kind) values ($1,'quasar.host','like'),($1,'agentone','copy')", [boss]);
  await src.query("insert into qs_agent_keys (agent_id, name, hash, last4, scopes, revoked_at, origins, day_cap) values ('agentone','ใช้อยู่',$1,'aaaa','{*}',null,'{}',null),('agentone','ยกเลิก',$2,'bbbb','{fn:chat}',now(),'{}',null),('agenttwo','เว็บ',$3,'cccc','{*}',null,'{https://shop.example}',50)", [sha(key), sha(revoked), sha(page)]); await src.query("insert into qs_key_places (key_id, place, n) select id, 'เว็บร้าน', 3 from qs_agent_keys where last4 = 'aaaa'");
  for (const [id, who, act] of [[`qs:${boss}:rid-1`, boss, 'qs_chat'], ['qs:run:1', boss, 'qs_train'], [`${other}:q`, other, 'ask']]) await src.query("insert into eco_ai_calls (id, account_id, action, model, credits, held_usd, cost_usd, status) values ($1,$2,$3,'m',0,0.05,0.012345,'done')", [id, who, act]);
  const read = async () => (await ro.query(file('ghola/migrate/export'))).rows[0].doc, load = async (d: any) => (await one(db, 'select gh_migrate.load($1) as r', [JSON.stringify(d)])).r; await assert.rejects(ro.query('delete from qs_agents'), /read-only/); const before = JSON.stringify(await read());
  doc = await read(); assert.doesNotMatch(JSON.stringify(doc), /@old\.co|hash-ลับ|ชื่อลับ/); assert.equal(doc.rows.qs_ai_calls.length, 2); const r = await load(doc); assert.deepEqual([r.moved_accounts, r.held_accounts, r.links_not_moved, r.templates_same], [1, 1, 0, true]); assert.deepEqual([r.rows.qs_agents, r.rows.qs_agent_keys, r.rows.qs_ai_calls, r.rows.qs_dataset_rows, r.rows.qs_profiles], [2, 3, 2, 2, 1]);
  const m = await one(db, "select * from gh_migrate.account_map where status = 'moved'"); assert.notEqual(m.new_id, boss); assert.deepEqual(await one(db, 'select plan, credits_left from qs_accounts where id = $1', [m.new_id]), { plan: 'free', credits_left: 0 }); assert.equal((await one(db, 'select count(*)::int n from qs_users where id = $1', [m.new_id])).n, 0);
  assert.deepEqual(await load(await read()), r); assert.equal((await one(db, "select new_id from gh_migrate.account_map where status = 'moved'")).new_id, m.new_id); await src.query("update qs_agents set name = 'แก้แล้ว' where id = 'agenttwo'"); await src.query("delete from qs_knowledge"); const r2 = await load(await read()); assert.equal(r2.rows.qs_knowledge, 0); assert.equal((await one(db, "select name from qs_agents where id = 'agenttwo'")).name, 'แก้แล้ว');
  const cut = structuredClone(doc); cut.rows.qs_agent_keys.pop(); await assert.rejects(load(cut), /ข้อมูลไม่ตรง/); const edit = structuredClone(doc); edit.rows.qs_agents[0].lessons = []; await assert.rejects(load(edit), /ข้อมูลไม่ตรง/); assert.equal((await one(db, 'select count(*)::int n from qs_agent_keys')).n, 3); await assert.rejects(load({ ...doc, busy: { runs: 1, calls: 0 } }), /งานค้าง/); await assert.rejects(load({ format: 2 }), /ผิดรูปแบบ/);
  assert.equal((await one(db, 'select id from neon_auth.user')).id, 7); assert.equal(JSON.stringify({ ...(await read()), rows: 0, sums: 0 }), JSON.stringify({ ...JSON.parse(before), rows: 0, sums: 0 }));
});
test('key เดิมหลังย้าย: ใช้ hash เดิม สิทธิ์ไม่ขยาย และที่ยกเลิกยังยกเลิก', async () => {
  const get = (k: string, o = {}) => handleKey(db, env as any, 'GET', 'Bearer ' + k, {}, o); assert.equal((await get(key)).status, 200); assert.equal((await get(revoked)).status, 401); assert.equal((await get(page)).status, 403); assert.equal((await get(page, { origin: 'https://shop.example', self: 'https://lab.example' })).status, 200);
  const p = await handleKey(db, env as any, 'POST', 'Bearer ' + key, { input: 'x' }); assert.ok([403, 503].includes(p.status), 'ยังไม่มีเจ้าของรับสิทธิ์ จึงยังไม่เรียก AI');
});
test('รับสิทธิ์: อีเมลตรงกันไม่พอ ต้องยืนยันอีเมลและมีรหัส ใช้ครั้งเดียว แล้วนำเข้าทับไม่ได้', async () => {
  const m = (await one(db, "select new_id from gh_migrate.account_map where status = 'moved'")).new_id, t = randomBytes(32).toString('base64url'), same = await A.signUp(db, env, { email: boss + '@old.co', name: '', pw: 'password-1' }), b = await A.googleIn(db, env, { email: 'boss@lab.test', name: 'b' }), agents = async (id: string) => (await handle(db, env as any, { id, email: 'a@b.co', name: 'n', plan: 'owner' }, 'GET', ['boot'])).body.agents.length;
  assert.equal(await agents(same), 0); await db.query('select gh_migrate.offer($1,$2)', [m, sha(t)]); await assert.rejects(A.claim(db, same, t), err(403)); for (const x of [null, 'x', 'a'.repeat(43)]) await assert.rejects(A.claim(db, b, x), err(410));
  assert.equal(await agents(b), 0);
  // A second offer must not allow the same migrated account to be claimed again.
  const second = randomBytes(32).toString('base64url'); await db.query('select gh_migrate.offer($1,$2)', [m, sha(second)]);
  const guard = await db.connect();
  let pending: ReturnType<typeof A.claim> | undefined;
  try {
    await guard.query('begin'); await guard.query("select pg_advisory_xact_lock(hashtext('gh_migrate'))");
    pending = A.claim(db, b, t);
    // Observe the blocked claim in Postgres, not just a timing assumption.
    let waiting = false;
    for (let i = 0; i < 50 && !waiting; i++) {
      waiting = !!(await one(db, "select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock' and wait_event = 'advisory' and query like '%gh_migrate%'"));
      if (!waiting) await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.ok(waiting, 'claim must wait for the migration transaction');
  } finally { await guard.query('rollback'); guard.release(); if (pending) await pending; }
  assert.equal((await pending!).agents, 2);
  await assert.rejects(A.claim(db, b, second), err(410)); assert.equal(await agents(b), 2); await assert.rejects(A.claim(db, b, t), err(410)); assert.equal((await handleKey(db, env as any, 'GET', 'Bearer ' + key, {})).status, 200); assert.equal((await one(db, 'select count(*)::int n from qs_ai_calls where account_id = $1 and imported', [b])).n, 2);
  await assert.rejects(db.query('select gh_migrate.load($1)', [JSON.stringify(doc)]), /ห้ามนำเข้าทับ/); assert.equal((await one(db, 'select credits_left c from qs_accounts where id = $1', [b])).c, 0);
});
test('ประวัติที่ย้ายมาไม่กินงบเดือนนี้ และคำขอเดิมคิดเงินครั้งเดียว', async () => {
  await db.query('update qs_settings set ai_enabled = true, month_cap_usd = 0.02'); const id = (await one(db, "insert into qs_accounts (plan, credits_left) values ('plus', 20) returning id")).id, go = (r: string, h = 0.01) => one(db, "select qs_ai_begin($1,$2,'qs_chat','m',$3) s", [r, id, h]).then((x) => x.s), left = async () => (await one(db, 'select credits_left c from qs_accounts where id = $1', [id])).c;
  assert.equal(await go('r1'), 'ok'); assert.equal(await left(), 8); assert.equal(await go('r1'), 'duplicate'); assert.equal(await left(), 8); assert.equal(await go('r2'), 'credits'); for (let i = 0; i < 2; i++) await db.query("select qs_ai_end('r1',false,0,0,0,'x')"); assert.equal(await left(), 20); assert.equal(await go('r3', 0.03), 'budget');
});
