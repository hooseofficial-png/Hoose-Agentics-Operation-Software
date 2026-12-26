import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { createUser } from '../src/account.ts';
import { saveState, newSpace } from '../src/state.ts';
import { saveProfile, onboarding, okAvatar } from '../src/profile.ts';

// Postgres จริง (ฐานแยกของไฟล์นี้)
process.env.TOKEN_KEY = 'test-only-key-'.repeat(4);
const base = process.env.TEST_DATABASE_URL ?? '', name = 'profile_test_' + process.pid; let root: pg.Pool, db: pg.Pool;
const sql = (f: string) => db.query(readFileSync(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'));
const mk = () => createUser(db, { email: randomUUID() + '@t.co', name: 'ทดสอบ', pw: 'password-1' });
const bad = (code: string) => (e: any) => e.status === 400 && e.code === code;
const JPEG = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]).toString('base64');

before(async () => {
  assert.match(base, /localhost|127\.0\.0\.1/, 'ทดสอบกับฐานข้อมูลในเครื่องเท่านั้น'); root = new pg.Pool({ connectionString: base }); await root.query('create database ' + name);
  const u = new URL(base); u.pathname = '/' + name; db = new pg.Pool({ connectionString: u.toString() });
  for (const f of ['001_ai_credits', '003_app', '004_sources', '005_oauth', '006_party', '007_ai_result', '008_quasar', '009_quasar_link', '010_files_guard', '011_auth', '014_workspace_map', '021_members', '022_rls_core', '025_profiles', '025_profiles', '033_private_access']) await sql(f); await db.query('update eco_auth_settings set private_mode = false');
});
after(async () => { await db.end(); await root.query('drop database ' + name); await root.end(); });

test('schema: เปิด RLS และลบผู้ใช้แล้วโปรไฟล์หายตาม', async () => {
  assert.equal((await db.query("select relrowsecurity from pg_class where relname = 'eco_profiles'")).rows[0].relrowsecurity, true);
  const id = await mk(); await saveProfile(db, id, { title: 'x' }); await db.query('delete from eco_accounts where id = $1', [id]);
  assert.equal((await db.query('select count(*)::int n from eco_profiles where user_id = $1', [id])).rows[0].n, 0);
});
test('บันทึกทีละขั้น: ขั้นหลังไม่ลบคำตอบของขั้นก่อน และไม่แตะคนอื่น', async () => {
  const a = await mk(), b = await mk();
  await saveProfile(db, a, { name: '  มินตรา  ', title: 'ผู้จัดการ', avatar: JPEG });
  await saveProfile(db, a, { jobs: ['คอนเทนต์', 'การตลาด', 'การตลาด'], jobOther: '' });
  await saveProfile(db, a, { size: '2-10' });
  const got = await onboarding(db, a);
  assert.deepEqual([got.name, got.title, got.jobs, got.size, got.avatar], ['มินตรา', 'ผู้จัดการ', ['การตลาด', 'คอนเทนต์'], '2-10', JPEG]);
  const other = await onboarding(db, b); assert.deepEqual([other.name, other.title, other.jobs, other.size, other.avatar], ['ทดสอบ', '', [], null, null]);
});
test('ข้อมูลผิดได้ 400 และไม่บันทึกอะไร', async () => {
  const a = await mk();
  for (const [b, code] of [[{ name: '' }, 'name'], [{ name: 'x'.repeat(61) }, 'name'], [{ title: 5 }, 'title'], [{ jobs: 'การตลาด' }, 'jobs'], [{ jobs: ['นักบิน'] }, 'jobs'], [{ jobOther: 'x'.repeat(61) }, 'jobOther'], [{ size: '7' }, 'size'], [{ size: null }, 'size'], [{ avatar: 'data:image/png;base64,AAAA' }, 'avatar'], [{ title: 'ดี', size: 'ผิด' }, 'size']] as const) await assert.rejects(saveProfile(db, a, b), bad(code), JSON.stringify(b));
  const got = await onboarding(db, a); assert.deepEqual([got.name, got.title, got.size], ['ทดสอบ', '', null]);
});
test('รูปโปรไฟล์: ต้องเป็น JPEG จริงและไม่ใหญ่เกิน', () => {
  assert.equal(okAvatar(JPEG), true);
  assert.equal(okAvatar('data:image/jpeg;base64,' + Buffer.from('<svg onload=alert(1)>').toString('base64')), false);
  assert.equal(okAvatar(JPEG + '" onerror="x'), false);
  assert.equal(okAvatar('data:image/jpeg;base64,/9j/' + 'A'.repeat(60000)), false);
});
test('สถานะเริ่มใช้งาน: ยังไม่มี Workspace → สร้างแล้วเห็น พร้อมแอปที่เชื่อมสำเร็จของตัวเองเท่านั้น', async () => {
  const a = await mk(), b = await mk(); assert.equal((await onboarding(db, a)).space, null);
  await newSpace(db, a, 'w1', 'สตูดิโอ', 'ทีม');
  await db.query("insert into eco_sources (account_id, workspace_id, kind, app, name, status) values ($1,'w1','link','notion','Notion','ok'), ($1,'w1','link','canva','Canva','wait'), ($2,'w1','link','linear','Linear','ok')", [a, b]);
  const got = await onboarding(db, a); assert.deepEqual(got.space, { id: 'w1', name: 'สตูดิโอ', role: 'owner' }); assert.deepEqual(got.apps, ['notion']);
  assert.equal((await onboarding(db, b)).space, null);
});
test('เป็นสมาชิกทีมแต่ไม่มี Workspace ของตัวเองและไม่ได้เปิดของทีม: ยังไม่ถือว่าเข้าแอปได้ (ตรงกับหน้าแอป)', async () => {
  const a = await mk(), b = await mk(); await newSpace(db, a, 'w9', 'ทีม', 'ทีม');
  await db.query("insert into eco_party_members (owner_id, space_id, member_id, role) values ($1,'w9',$2,'edit')", [a, b]);
  await db.query(`insert into eco_app_state (account_id, data) values ($1, '{"list":[],"spaces":{}}')`, [b]);
  assert.equal((await onboarding(db, b)).space, null);
});
