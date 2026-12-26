// กุญแจเจ้าของในเบราว์เซอร์จริง: passkey จำลองของ Chromium + กุญแจแม่ที่สร้างในเทสต์
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { base, call, db, device, down, person, up, type Who } from './kit.ts';
const k = generateKeyPairSync('ed25519'), root = 'qok1_' + k.publicKey.export({ format: 'jwk' }).x, mother = (t: string) => sign(null, Buffer.from(t), k.privateKey).toString('base64url');
let boss: Who, d: any, cdp: any, auth: string;
before(async () => { await up({ OWNER_EMAIL: 'boss@browser.e2e.example', OWNER_ROOT_KEY: root }); boss = await person('boss'); d = await device(boss); cdp = await d.ctx.newCDPSession(d.page); await cdp.send('WebAuthn.enable'); auth = (await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } })).authenticatorId; });
after(down);
const cap = async () => (await db.query('select signup_open from eco_auth_settings')).rows[0].signup_open as boolean;
const box = () => d.page.getByRole('region', { name: 'กุญแจเจ้าของ' }), signups = () => d.page.getByRole('region', { name: 'การสมัคร' });

test('ล็อกแล้ว: session ของเจ้าของอย่างเดียวสั่งไม่ได้ทุกคำสั่ง · อ่านได้ตามเดิม', async () => {
  for (const [m, p, b] of [['POST', '/api/admin/ai', { enabled: false }], ['PATCH', '/api/admin/access', { closed: true }], ['POST', '/api/admin/access', { emails: ['a@b.co'] }], ['DELETE', '/api/admin/access', { email: 'a@b.co' }], ['POST', '/api/admin/signup', { open: false }]] as const) { const r = await call(boss.cookie, m, p, b); assert.equal(`${r.status} ${r.body.error}`, '403 owner_nokey', p); }
  assert.equal((await call(boss.cookie, 'GET', '/api/admin/access')).status, 200); const other = await person('other'); assert.equal((await call(other.cookie, 'GET', '/api/owner/keys')).status, 403); assert.equal((await call(other.cookie, 'POST', '/api/owner/keys', { do: 'start' })).status, 403); assert.equal((await call('', 'GET', '/api/owner/keys')).status, 401);
  assert.equal((await fetch(base + '/api/owner/keys', { method: 'POST', headers: { cookie: boss.cookie, origin: 'https://evil.test' }, body: '{}' })).status, 403);
});
test('เพิ่ม passkey → กุญแจแม่เซ็น → สั่งงานผ่าน passkey ได้จริง', async () => {
  await d.open('/connect'); await box().getByLabel('ชื่ออุปกรณ์').fill('มือถือทดสอบ'); await box().getByRole('button', { name: 'เพิ่ม passkey' }).click();
  const text = await box().getByLabel('ใบขอ').innerText(); assert.match(text, /^QUARK-OWNER-V1\nact: key\.add\napp: quark\nhost: localhost:\d+\n/);
  await box().getByLabel(/ลายเซ็นจากกุญแจแม่/).fill('A'.repeat(86)); await box().getByRole('button', { name: 'เปิดใช้ passkey' }).click(); await d.page.getByText('ลายเซ็นไม่ตรงกับกุญแจแม่').first().waitFor();
  await box().getByLabel(/ลายเซ็นจากกุญแจแม่/).fill(mother(text)); await box().getByRole('button', { name: 'เปิดใช้ passkey' }).click(); await box().getByText('ใช้ได้', { exact: true }).waitFor(); await box().getByText('มี passkey ดอกเดียว').waitFor();
  if (process.env.SHOT) await box().screenshot({ path: process.env.SHOT + '-desk.png' });
  await signups().getByRole('button', { name: 'ปิดรับสมัคร' }).click(); await signups().getByRole('button', { name: 'เปิดรับสมัคร' }).waitFor(); assert.equal(await cap(), false);
  assert.equal((await call(boss.cookie, 'POST', '/api/admin/signup', { open: true })).status, 428, 'session อย่างเดียวยังไม่พอ'); assert.equal(await cap(), false);
});
test('ไม่ผ่านลายนิ้วมือ = คำสั่งไม่ถูกทำ และบอกเหตุผล', async () => {
  await cdp.send('WebAuthn.setUserVerified', { authenticatorId: auth, isUserVerified: false }); await signups().getByRole('button', { name: 'เปิดรับสมัคร' }).click(); await d.page.getByText('ยังไม่ได้ยืนยันด้วย passkey').first().waitFor(); assert.equal(await cap(), false);
  await cdp.send('WebAuthn.setUserVerified', { authenticatorId: auth, isUserVerified: true });
});
test('ถอน passkey ด้วยกุญแจแม่แล้วสั่งไม่ได้อีก · มือถือไม่ล้นจอ', async () => {
  await d.page.setViewportSize({ width: 390, height: 844 }); await box().getByRole('button', { name: 'ถอน มือถือทดสอบ' }).click(); const text = await box().getByLabel('ใบขอ').innerText(); assert.match(text, /act: key\.revoke/);
  const w = await box().evaluate((e: HTMLElement) => [e.scrollWidth, e.clientWidth]); assert.ok(w[0] <= w[1] + 1, w.join('>')); if (process.env.SHOT) await box().screenshot({ path: process.env.SHOT + '-phone.png' });
  await box().getByLabel(/ลายเซ็นจากกุญแจแม่/).fill(mother(text)); await box().getByRole('button', { name: 'ถอน passkey', exact: true }).click(); await box().getByText('ยังไม่มี passkey ที่ใช้ได้').waitFor(); assert.equal((await call(boss.cookie, 'POST', '/api/admin/signup', { open: true })).status, 403); assert.deepEqual(d.errors, []);
});
