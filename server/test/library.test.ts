// การค้นผลงานใน Library (design/prototype/Library.dc.html): เจอจากชื่อ ลูกค้า และเนื้อหา · ข้อมูลผิดรูปไม่ทำให้รายการพัง · ไม่เรียก AI
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../../design/prototype/Library.dc.html', import.meta.url), 'utf8');
const line = (n: string) => html.match(new RegExp('^const ' + n + ' = .*$', 'm'))![0];
const { safe, hit } = new Function(['part', 'safe', 'hit'].map(line).join('\n') + '\nreturn { safe, hit };')() as { safe: (a: any) => any; hit: (x: any, q: string) => boolean };
const row = (a: any) => ({ name: a.name, info: 'Presentation · Sandbox', a: safe(a) });

test('ค้นจากชื่อ ชื่อลูกค้า หัวข้อ และเนื้อหา', () => {
  const x = row({ name: 'Pitch', client: 'ลานภา', body: [{ t: 'ปัญหา', p: 'ลูกค้ารอคิวนาน' }] });
  for (const q of ['', 'pitch', 'ลานภา', 'ปัญหา', 'รอคิว']) assert.ok(hit(x, q), q);
  assert.equal(hit(x, 'ไม่มีคำนี้'), false);
});
test('เนื้อหาผิดรูปยังค้นด้วยชื่อได้ ไม่โยน error และไม่แก้ของเดิม', () => {
  for (const body of ['ข้อความล้วน', [null], [undefined, 3, 'x'], {}, 7, null]) {
    const a = { name: 'Pitch', body }, before = JSON.stringify(a), x = row(a);
    assert.ok(hit(x, 'pitch')); assert.equal(hit(x, 'ไม่มีคำนี้'), false); assert.ok(Array.isArray(x.a.body) && x.a.body.every((b: any) => b && typeof b === 'object')); assert.equal(JSON.stringify(a), before);
  }
  assert.ok(hit(row({ name: 'n', body: 'ข้อความล้วน' }), 'ข้อความล้วน'));
  const good = { name: 'n', body: [{ t: 'a', p: 'b' }] }; assert.equal(safe(good), good);
});
