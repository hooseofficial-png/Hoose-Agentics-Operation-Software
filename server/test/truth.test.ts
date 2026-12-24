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
