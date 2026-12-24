// หน้าจอจริงต้องไม่มีตัวเลขหรือปุ่มจากต้นแบบที่ทำให้เข้าใจผิด (BUG-002, BUG-003)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const page = (n: string) => readFileSync(new URL('../../design/prototype/' + n + '.dc.html', import.meta.url), 'utf8');

test('BUG-002: ปุ่ม "ดูในมุมของ" แพ็กเกจอื่น ไม่ขึ้นเมื่อใช้บัญชีจริง', () => {
  const s = page('Account'), at = s.indexOf('ดูในมุมของ</span>');
  assert.ok(at > 0); assert.ok(s.lastIndexOf('<sc-if value="{{demo}}"', at) > s.lastIndexOf('</sc-if>', at), 'ต้องอยู่ใน sc-if demo');
  assert.ok(s.includes('demo: !acct().real'));
});
test('BUG-003: จำนวน Agents บน Overview ไม่หารด้วยตัวที่ผู้ใช้มองไม่เห็นและเปิดไม่ได้', () => {
  assert.ok(page('Main').includes("kpis: [['Agents', crew.length, 'Data']"));
});
test('BUG-004: ของที่ทิ้งจาก Library กู้คืนได้จากหน้า Library แม้ Janitor ปิดอยู่', () => {
  const s = page('Library');
  assert.ok(s.includes('<section aria-label="ถังขยะ"')); assert.ok(s.includes('back: () => untoss(x.id)'));
});

// Agent เริ่มต้นเขียนซ้ำอยู่ในสคริปต์ของทุกหน้า จึงต้องตรวจว่าเหมือนกันทุกหน้า
const lines = (s: string, a: string, z: string) => { const i = s.indexOf(a); assert.ok(i >= 0, a); return s.slice(i, s.indexOf(z, i) + z.length); };
test('BUG-001: ทุก Workspace มี Chief ไม่เกิน 6 ตัว เหมือนกันทุกหน้า และครบทุกตารางที่ใช้', () => {
  const dir = new URL('../../design/prototype/', import.meta.url), all = readdirSync(dir).filter((f) => f.endsWith('.dc.html')).map((f) => page(f.replace('.dc.html', ''))).filter((s) => s.includes('const BASE = '));
  const block = (s: string) => lines(s, 'const CHIEFS = [', 'gen: 0 }));');
  assert.ok(all.length > 10); assert.equal(new Set(all.map(block)).size, 1, 'ทุกหน้าต้องเหมือนกัน');
  const list = new Function(block(all[0]) + ' return CHIEFS;')() as { key: string; name: string; std: boolean; app: string; can: string[] }[];
  assert.ok(list.length <= 6); for (const k of ['ceo', 'cto', 'cfo', 'cmo']) assert.ok(list.some((x) => x.key === k), k);
  for (const s of all) { const prof = new Function(lines(s, 'const PROF = {', '};') + ' return PROF;')(); for (const x of list) { assert.ok(x.std && x.can.length); assert.equal(prof[x.key]?.length, 6, x.key); } }
  assert.ok(readFileSync(new URL('../../scripts/build-proto.mjs', import.meta.url), 'utf8').includes('p.key === key && !p.std'), 'แอปจริงเปิด Chief ให้เลย');
});
test('ปิด Chief แล้วยังเห็นในหน้า Agents และเปิดกลับได้', () => { assert.ok(page('Data').includes('x.mod || x.std || !isOff(x.key)')); });

test('ระดับการคิด: งานยากเลือกแบบคิดลึก งานทั่วไปไม่ถูกคิดแพงขึ้น และเหมือนกันทุกหน้า', () => {
  const dir = new URL('../../design/prototype/', import.meta.url), all = readdirSync(dir).filter((f) => f.endsWith('.dc.html')).map((f) => page(f.replace('.dc.html', ''))).filter((s) => s.includes('const COST = {'));
  const block = (s: string) => lines(s, 'const COST = {', 'length > 600);'); assert.equal(new Set(all.map(block)).size, 1);
  const pick = (left: number) => new Function('leftNow', block(all[0]) + ' return deepFor;')(() => left) as (k: string, t: string, n?: number) => boolean, deep = pick(1000);
  for (const t of ['ทำ interactive dashboard', 'วางกลยุทธ์เข้าตลาดใหม่', 'งานพรีเมียม ขอเจ๋งๆ', 'ก'.repeat(601)]) assert.equal(deep('runpro', t), true, t.slice(0, 40));
  for (const t of ['', 'ทำใบเสนอราคาให้ลูกค้า', 'เปลี่ยนงบเป็น 45,000 บาท', 'สั้นลง']) assert.equal(deep('runpro', t), false, t);
  assert.equal(deep('runpro', 'สรุปไฟล์', 3), true); assert.equal(pick(34)('runpro', 'วางกลยุทธ์'), false, 'credits ไม่พอใช้แบบปกติ');
  // ราคาบนหน้าจอต้องตรงกับที่ server หักจริง
  const sql = readFileSync(new URL('../sql/029_deep.sql', import.meta.url), 'utf8'), cost = new Function('leftNow', block(all[0]) + ' return COST;')(() => 0);
  assert.equal(cost.runpro[0], Number(sql.match(/'run_pro', (\d+)/)![1])); assert.equal(cost.run[0], 15);
});

test('BUG-009: หน้า Connect ไม่เรียก /api/admin/ai เมื่อไม่ใช่เจ้าของ', () => {
  const s = readFileSync(new URL('../../app/x/Connect.tsx', import.meta.url), 'utf8');
  assert.ok(s.includes("if (o && !o.owner) return setAi({ notOwner: true })")); assert.equal(s.split("fetch('/api/admin/ai', { cache: 'no-store' }).then").length, 2);
});
test('BUG-018: animation ของหน้าไม่ทิ้ง transform ไว้ที่กล่องแม่ ซึ่งทำให้เมนู position:fixed หลุดจากจุดที่กด', () => {
  const dir = new URL('../../design/prototype/', import.meta.url), bad = readdirSync(dir).filter((f) => f.endsWith('.dc.html')).filter((f) => /animation:pg-rise [^;}]*\bboth\b/.test(page(f.replace('.dc.html', ''))));
  assert.deepEqual(bad, []);
});
