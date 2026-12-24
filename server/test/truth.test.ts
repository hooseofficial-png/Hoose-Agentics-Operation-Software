// หน้าจอจริงต้องไม่มีตัวเลขหรือปุ่มจากต้นแบบที่ทำให้เข้าใจผิด (BUG-002, BUG-003)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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
