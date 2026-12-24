import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitWork } from '../src/split.ts';
import { patch } from '../../lib/outcome.ts';
const FILE = '# งบ\n\nสถานะ: โครง\n\n## 1. ค่าเช่า\n| ก | ข |\n|---|---|\n| เช่า | [รอ] |\n\n## 2. ลงทุน\n```\n## ไม่ใช่หัวข้อ\n```\nเครื่องชง\n\n## 3. ความเสี่ยง\n- ยอดตก';
const work = { name: 'งบ', sections: [{ at: 1, title: 'งบ.md', points: [FILE], who: 'CFO', ref: 0 }, { at: 2, title: 'สรุป', points: ['ก', 'ข'], who: 'CEO', ref: 2 }] };
const S: any = splitWork(work), run = (changes: any[]) => patch<any>(work.sections, S.back({ say: 'x', changes }).changes, (s) => s), sec = (title: string, ...points: string[]) => ({ title, points, who: '', ref: 0 });

test('BUG-015: ไฟล์ยาวถูกแบ่งตามหัวข้อ และการแก้หนึ่งหัวข้อไม่แตะส่วนอื่นแม้แต่ตัวเดียว', () => {
  assert.deepEqual(S.work.sections.map((s: any) => s.title), ['งบ.md (ส่วนต้น)', '1. ค่าเช่า', '2. ลงทุน', '3. ความเสี่ยง', 'สรุป']); assert.deepEqual(S.work.sections.map((s: any) => s.at), [1, 2, 3, 4, 5]);
  const r = run([{ do: 'replace', at: 2, section: sec('1. ค่าเช่า', '| ก | ข |', '|---|---|', '| เช่า | 20,000 |') }]);
  assert.equal(r[0].points[0], FILE.replace('[รอ]', '20,000')); assert.equal(r[0].title, 'งบ.md'); assert.equal(r[0].who, 'CFO'); assert.deepEqual(r[1], work.sections[1]);
  assert.equal(run([{ do: 'replace', at: 2, section: sec('1. ค่าเช่า', '## 1. ค่าเช่า\n| ก | ข |\n|---|---|\n| เช่า | 5 |') }])[0].points[0], FILE.replace('[รอ]', '5'), 'Claude ใส่หัวข้อซ้ำมา');
  assert.equal(run([{ do: 'replace', at: 1, section: sec('งบ.md (ส่วนต้น)', '# งบ\n\nสถานะ: เสร็จ') }])[0].points[0], FILE.replace('โครง', 'เสร็จ'));
});
test('BUG-015: เพิ่ม ลบ และแก้หัวข้อสุดท้ายในไฟล์ กับผลงานแบบเดิมที่ไม่มีหัวข้อย่อย', () => {
  assert.equal(run([{ do: 'remove', at: 4 }])[0].points[0].trimEnd(), FILE.slice(0, FILE.indexOf('## 3')).trimEnd());
  assert.ok(run([{ do: 'add', at: 4, section: sec('4. ประกัน', 'ปีละครั้ง') }])[0].points[0].endsWith('- ยอดตก\n## 4. ประกัน\nปีละครั้ง'));
  assert.deepEqual(run([{ do: 'replace', at: 5, section: sec('สรุป', 'ใหม่') }])[1].points, ['ใหม่']); assert.deepEqual(run([{ do: 'add', at: 5, section: sec('ท้าย', 'z') }]).map((s) => s.title), ['งบ.md', 'สรุป', 'ท้าย']);
  assert.deepEqual(run([{ do: 'remove', at: 5 }]).map((s) => s.title), ['งบ.md']); assert.deepEqual(run([]), work.sections); assert.deepEqual(S.back({ changes: [{ do: 'replace', at: 3, section: S.work.sections[2] }] }).changes, [], 'แก้แล้วเหมือนเดิม = ไม่มีการเปลี่ยน');
  const plain: any = splitWork({ sections: [work.sections[1]] }); assert.deepEqual(plain.work.sections[0].points, ['ก', 'ข']); assert.equal(splitWork(null), null); assert.equal(splitWork({}), null);
});
test('BUG-015: ถ้า Claude ย่อของเดิมเป็นคำว่าคงเดิม ไม่รับคำตอบนั้น', () => {
  assert.throws(() => S.back({ changes: [{ do: 'replace', at: 3, section: sec('2. ลงทุน', '(คงเดิม)') }] })); assert.throws(() => (splitWork({ sections: [{ title: 'a', points: ['ข้อความยาวมากที่ต้องไม่หาย'.repeat(5)] }] }) as any).back({ changes: [{ do: 'replace', at: 1, section: sec('a', 'ส่วนอื่นคงเดิม') }] }));
});
