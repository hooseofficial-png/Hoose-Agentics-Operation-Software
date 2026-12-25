// ด่าน 2 ของ Roadmap บนหน้าจอจริง: สองเครื่อง, ปิดหน้ากลางงาน, ยกเลิก, ลองใหม่, ประชุม และจอสัมผัส · Claude เป็นตัวจำลอง
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, readFileSync } from 'node:fs';
import { up, down, ai, release, person, device, devices, credits, price, until, space, db, type Who } from './kit.ts';

before(up); after(down); beforeEach(() => { ai.next = 'ok'; ai.hold = false; ai.ms = 0; ai.asked.length = 0; });
type Dev = Awaited<ReturnType<typeof device>>;
const rooms = async (d: Dev): Promise<any[]> => Object.values((await space(d.page)).work ?? {});
const saved = (d: Dev) => d.page.evaluate(() => (window as any).__ecoFlush());
// สั่งงานให้แผนกเดียวจากฟอร์มจริง · ข้อมูลพอแล้วเริ่มเองโดยไม่ต้องอนุมัติ
const order = async (d: Dev, text: string, room: string) => {
  await d.page.getByRole('button', { name: '+ สั่งงาน', exact: true }).click(); const f = d.page.getByRole('region', { name: 'สั่งงาน', exact: true }); await f.getByLabel('คำสั่งงาน').fill(text);
  const picks = f.getByRole('group', { name: 'ส่งให้แผนก' }).getByRole('button').filter({ hasNotText: 'ไม่มี Agent' });
  for (let i = 0; i < await picks.count(); i++) { const b = picks.nth(i); if ((await b.getAttribute('aria-pressed') === 'true') !== (await b.innerText()).includes(room)) await b.click(); }
  await f.getByRole('button', { name: /^เริ่มงาน/ }).click();
};
const phase = (d: Dev, p: string) => until(async () => (await rooms(d)).some((w) => w.phase === p), 'ห้องถึงขั้น ' + p, 40_000);
const see = async (d: Dev, text: string) => { const b = d.page.getByRole('complementary').getByRole('button').filter({ hasText: text }).first(); if (!await b.isVisible()) await d.page.locator('button[aria-expanded]', { hasText: 'แผง' }).first().click(); await b.click(); };
const phone = () => ({ ...devices['iPhone 13'], defaultBrowserType: undefined });
const calm = (d: Dev) => assert.deepEqual(d.errors, []);
// เหมือน Safari บน iOS: ไม่มี contextmenu จากการกดค้าง
const likeIos = (d: Dev) => d.page.addInitScript(() => addEventListener('contextmenu', (e) => { if (e.isTrusted) e.stopImmediatePropagation(); }, true));
const touch = async (d: Dev) => { const c = await d.ctx.newCDPSession(d.page); return (type: string, ...p: [number, number][]) => c.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y], id) => ({ x, y, id })) }); };
const hold = async (d: Dev, x: number, y: number) => { const t = await touch(d); await t('touchStart', [x, y]); await d.page.waitForTimeout(750); await t('touchEnd'); await d.page.waitForTimeout(150); };
// เมนูต้องเปิดในจอ ใกล้จุดที่แตะ · เคยหลุดออกนอกจอเพราะ animation ทิ้ง transform ไว้ที่กล่องแม่
const inView = async (d: Dev, x?: number) => { const b = (await d.page.locator('[role="menu"]').first().boundingBox())!, v = d.page.viewportSize()!; assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= v.width && b.y + b.height <= v.height, JSON.stringify(b)); if (x !== undefined) assert.ok(Math.abs(b.x - x) < 2, 'ตรงจุดที่แตะ ' + JSON.stringify(b)); };

test('A-01: รีเฟรชตอนวางแผน และปิดหน้าตอนรัน แล้วรับผลต่อได้ หัก credits ครั้งเดียว ผลอยู่ใน Library', async () => {
  const a = await person('a'); let d = await device(a); await d.open('/office'); ai.ms = 4000; ai.hold = true; const all = 1000 - await price('brief') - await price('run');
  await order(d, 'ทำแผนเปิดตัว', 'Marketing'); await until(async () => ai.asked.length === 1, 'ส่งวางแผน'); await saved(d); await d.open('/office');
  await phase(d, 'run'); assert.deepEqual(ai.asked, ['brief', 'run']); assert.equal(await credits(a), all); await saved(d); calm(d); await d.ctx.close();
  release(); d = await device(a); await d.open('/office'); await phase(d, 'done');
  assert.deepEqual(ai.asked, ['brief', 'run']); assert.equal(await credits(a), all);
  await d.open('/library'); await d.page.getByText('แผนเปิดตัว').first().waitFor(); assert.equal((await db.query('select count(*)::int n from eco_outcomes where workspace_id = (select workspace_id from eco_ai_calls where account_id = $1 limit 1)', [a.id])).rows[0].n, 1);
  // F-01: ปุ่มส่งออกได้ไฟล์จริง ชื่อบอกรอบ · server ล่มเห็นเหตุผลและกดใหม่ได้
  await d.page.getByRole('button', { name: /แผนเปิดตัว/ }).first().click(); const out = d.page.getByRole('group', { name: 'ส่งออก', exact: true });
  for (const [name, ext, magic] of [['PDF', 'pdf', '%PDF'], ['PowerPoint', 'pptx', 'PK']]) { const [f] = await Promise.all([d.page.waitForEvent('download'), out.getByRole('button', { name }).click()]); assert.match(f.suggestedFilename(), new RegExp('รอบ 1\\.' + ext + '$')); const at = await f.path(); assert.ok(readFileSync(at).toString('latin1').startsWith(magic)); if (process.env.SHOTS) copyFileSync(at, process.env.SHOTS + '/library.' + ext); await out.getByRole('button', { name }).waitFor(); }
  if (process.env.SHOTS) await d.page.screenshot({ path: process.env.SHOTS + '/library-export.png' });
  await d.page.route('**/api/outcomes/file*', (x: any) => x.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"server","say":"ระบบขัดข้อง ลองใหม่อีกครั้ง"}' })); await out.getByRole('button', { name: 'PDF' }).click(); await d.page.getByRole('alert').filter({ hasText: 'ระบบขัดข้อง' }).waitFor(); assert.ok(await out.getByRole('button', { name: 'PDF' }).isEnabled()); await d.page.unroute('**/api/outcomes/file*');
  assert.deepEqual(ai.asked, ['brief', 'run']); assert.equal(await credits(a), all); calm(d); await d.ctx.close();
});

test('A-01: ยกเลิกงานจากหน้าจอได้ credits คืน · ล้มเหลวเห็นเหตุผลและลองใหม่ได้', async () => {
  const a = await person('c'), d = await device(a), had = 1000 - await price('brief'); await d.open('/office'); ai.hold = true; await order(d, 'ทำแผนยกเลิก', 'Marketing'); await phase(d, 'run'); assert.equal(await credits(a), had - await price('run'));
  await see(d, 'ทำแผนยกเลิก'); d.page.once('dialog', (x: any) => x.accept()); await d.page.getByRole('button', { name: 'ยกเลิกงานนี้' }).click(); await until(async () => await credits(a) === had, 'คืน credits', 40_000); await until(async () => !(await rooms(d)).some((w) => w.phase === 'run'), 'งานออกจากสถานะรัน', 40_000);
  const again = d.page.getByRole('complementary').getByRole('button', { name: /^ลอง/ }).first(), runs = () => ai.asked.filter((x) => x === 'run').length;
  ai.hold = false; ai.next = 'error'; await again.click(); await until(async () => runs() === 2, 'ส่งครั้งที่สอง'); await phase(d, 'fail'); await until(async () => await credits(a) === had, 'คืน credits เมื่อล้มเหลว', 40_000);
  await d.page.getByRole('alert').first().waitFor(); ai.next = 'ok'; await again.click(); await phase(d, 'done'); assert.equal(await credits(a), had - await price('run')); assert.deepEqual(ai.asked, ['brief', 'run', 'run', 'run'], 'ลองใหม่ไม่วางแผนซ้ำ'); calm(d); await d.ctx.close();
});

test('Q-02: สองเครื่องแก้พร้อมกัน คนละชิ้นรวมให้ ชิ้นเดียวกันถามคน และไม่มีงานหาย', async () => {
  const a = await person('q'), one = await device(a), two = await device(a, phone()); await one.open('/structure'); await two.open('/structure');
  const add = (d: Dev, id: string, name: string) => d.page.evaluate(([id, name]: string[]) => (window as any).__hooseEco4.set((v: any) => ({ org: { ...v.org, nodes: [...v.org.nodes, { id, name, text: '', x: 60, y: 60, roles: [] }] } })), [id, name]);
  const names = async (d: Dev) => (await space(d.page)).org.nodes.map((n: any) => n.name).sort().join();
  // เปลี่ยนคนละเรื่องระหว่างเน็ตหลุดทั้งคู่
  await one.ctx.setOffline(true); await two.ctx.setOffline(true); await add(one, 'n-one', 'จากคอม'); await two.page.evaluate(() => (window as any).__hooseEco4.set((v: any) => ({ folders: [...v.folders, { id: 'f-two', name: 'จากมือถือ' }] })));
  await one.ctx.setOffline(false); await two.ctx.setOffline(false); await saved(one); await saved(two);
  for (const d of [one, two]) await until(async () => { const v = await space(d.page); return v.org.nodes.some((n: any) => n.id === 'n-one') && v.folders.some((f: any) => f.id === 'f-two'); }, 'ทั้งสองเครื่องเห็นครบ');
  assert.equal(await one.page.locator('dialog[data-clash]').count() + await two.page.locator('dialog[data-clash]').count(), 0);
  // แก้โฟลเดอร์เดียวกันไม่ตรงกัน
  const name = (d: Dev, n: string) => d.page.evaluate((n: string) => (window as any).__hooseEco4.set((v: any) => ({ folders: v.folders.map((f: any) => f.id === 'f-two' ? { ...f, name: n } : f) })), n);
  await two.ctx.setOffline(true); await name(one, 'ชื่อจากคอม'); await saved(one); await name(two, 'ชื่อจากมือถือ'); await two.ctx.setOffline(false); await saved(two);
  const ask = two.page.locator('dialog[data-clash]'); await ask.waitFor(); const box = await ask.boundingBox(); assert.ok(box!.x >= 0 && box!.x + box!.width <= 390, 'กล่องถามไม่ล้นจอมือถือ');
  await ask.locator('[data-how="both"]').tap(); await saved(two);
  await until(async () => two.page.evaluate(() => { const s = (window as any).__hooseEco4, all = Object.values(s.all()).flatMap((x: any) => x.folders ?? []).map((f: any) => f.name); return all.includes('ชื่อจากคอม') && all.includes('ชื่อจากมือถือ'); }), 'เก็บครบทั้งสองแบบ'); await names(one);
  calm(one); calm(two); await one.ctx.close(); await two.ctx.close();
});

test('Q-02: สองเครื่องเปิดออฟฟิศค้างไว้ตลอดงาน ได้ผลเท่ากัน ไม่ถามชน ไม่ส่งงานซ้ำ', async () => {
  const a = await person('w'), one = await device(a), two = await device(a, phone()); await one.open('/office'); await two.open('/office'); await order(one, 'ทำแผนสองจอ', 'Marketing');
  await phase(one, 'done'); await phase(two, 'done');
  await one.page.waitForTimeout(6000); assert.deepEqual(ai.asked, ['brief', 'run']); for (const d of [one, two]) { assert.equal(await d.page.locator('dialog[data-clash]').count(), 0); assert.equal((await space(d.page)).assets.filter((x: any) => x.id.startsWith('of-')).length, 1); calm(d); await d.ctx.close(); }
});

test('O-02: ประชุมทุกฝ่าย ตัดสินใจ และปิดประชุมจากหน้าจอ บนคอมและมือถือ', async () => {
  for (const [name, opt] of [['m', {}], ['n', phone()]] as const) {
    ai.asked.length = 0; const a = await person(name), d = await device(a, opt); await d.open('/office'); const go = d.page.getByRole('button', { name: 'เรียกประชุม', exact: true }); if (!await go.isVisible()) await d.page.locator('button[aria-expanded]', { hasText: 'แผง' }).first().click();
    await d.page.getByLabel('หัวข้อประชุม').fill('เปิดไลน์สินค้าใหม่'); await go.click(); await until(async () => ai.asked.includes('meet'), 'ส่งประชุม'); assert.deepEqual(ai.asked, ['meet']); assert.equal(await credits(a), 1000 - await price('meet'));
    const all = d.page.getByRole('button', { name: 'ดูทั้งหมดเลย' }); await all.click(); await d.page.getByText('เปิดตัวในไตรมาสหน้า').first().waitFor(); assert.ok(await d.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'ไม่ล้นแนวนอน');
    await d.page.getByRole('button', { name: 'อนุมัติ', exact: true }).first().click(); await d.page.getByRole('button', { name: /^ปิดประชุม · บันทึก/ }).click(); await until(async () => (await space(d.page)).backlog?.some((b: any) => JSON.stringify(b).includes('เปิดตัวในไตรมาสหน้า')), 'ข้อเสนอที่อนุมัติเข้า Backlog'); assert.deepEqual(ai.asked, ['meet']); calm(d); await d.ctx.close();
  }
});

test('O-02: จอสัมผัส เลือกห้องไม่สั่งงาน สองนิ้วซูม และกดค้างเปิดเมนูแม้เบราว์เซอร์ไม่ส่ง contextmenu (iOS)', async () => {
  const a = await person('t'), d = await device(a, phone()); await likeIos(d); await d.open('/office'); const map = (await d.page.locator('#office-map').boundingBox())!, x = map.x + map.width / 2, y = map.y + map.height / 2, menu = d.page.locator('[role="menu"][aria-label^="เมนูลัด"]');
  const shot = () => d.page.evaluate(() => (document.getElementById('office-map') as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 200, 200).data.reduce((n, v, i) => (n * 31 + v * (i % 7)) % 1e9, 7));
  const t = await touch(d); await t('touchStart', [x, y]); await t('touchEnd'); await d.page.waitForTimeout(500); assert.equal(await menu.count(), 0, 'แตะสั้นไม่เปิดเมนู'); assert.deepEqual(ai.asked, []); assert.equal(await credits(a), 1000);
  await d.open('/office'); const before = await shot(); await t('touchStart', [x - 40, y], [x + 40, y]); for (let i = 1; i <= 6; i++) await t('touchMove', [x - 40 - i * 12, y], [x + 40 + i * 12, y]); await d.page.waitForTimeout(700); await t('touchEnd'); assert.notEqual(await shot(), before, 'ซูมแล้วภาพเปลี่ยน'); assert.equal(await menu.count(), 0, 'สองนิ้วไม่เปิดเมนู');
  await t('touchStart', [x, y]); for (let i = 1; i <= 6; i++) await t('touchMove', [x + i * 8, y]); await d.page.waitForTimeout(700); await t('touchEnd'); assert.equal(await menu.count(), 0, 'ลากไม่เปิดเมนู');
  await hold(d, x, y); await menu.waitFor(); await d.page.waitForTimeout(600); assert.equal(await menu.count(), 1, 'เมนูยังอยู่หลังยกนิ้ว'); await menu.getByRole('menuitem').first().tap(); assert.deepEqual(ai.asked, []);
  await d.open('/structure'); const node = d.page.locator('[data-node]').first(); await node.scrollIntoViewIfNeeded(); const nb = (await node.boundingBox())!; await hold(d, nb.x + nb.width / 2, nb.y + nb.height / 2); await d.page.getByRole('menuitem', { name: 'ซ่อนกล่อง' }).waitFor(); await inView(d);
  await d.page.evaluate(() => (window as any).__hooseEco4.set((v: any) => ({ folders: [...v.folders, { id: 'fx', name: 'งานลูกค้า' }] }))); await saved(d); await d.open('/library'); const fb = d.page.locator('[data-folder="fx"]').first(); await fb.scrollIntoViewIfNeeded(); const f = (await fb.boundingBox())!; await hold(d, f.x + 20, f.y + f.height / 2); await d.page.getByRole('menuitem').first().waitFor(); await inView(d, f.x + 20);
  calm(d); await d.ctx.close();
});
