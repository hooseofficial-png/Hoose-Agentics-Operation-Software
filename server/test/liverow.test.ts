// UX-01: ข้อความช่องว่างยาว (เช่นจาก Webhook หรือผลงาน) ต้องไม่ทำให้หน้า Overview ค้าง
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const line = readFileSync('design/prototype/LiveRow.dc.html', 'utf8').split('\n').find((l) => l.startsWith('const plainText'))!;
const plainText = new Function(line + ' return plainText;')() as (t: unknown) => string;

test('plainText ตัดเครื่องหมาย Markdown และเส้นตาราง', () => {
  assert.equal(plainText('# หัวข้อ\n\n| ก | ข |\n|---|:--|\n| 1 | 2 |\n- [x] เสร็จ\n```js\nx\n```\nท้าย'), 'หัวข้อ ก ข 1 2 เสร็จ ท้าย');
  assert.equal(plainText(['a', 'b']), 'a b'); assert.equal(plainText(null), '');
});
test('plainText ใช้เวลาสั้นกับช่องว่างยาว', () => {
  const t = performance.now(); for (let i = 0; i < 50; i++) assert.equal(plainText(' '.repeat(590) + 'ก'), 'ก');
  const ms = performance.now() - t; assert.ok(ms < 500, '50 รอบใช้ ' + ms.toFixed(0) + ' ms');
});
