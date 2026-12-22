import test from 'node:test';
import assert from 'node:assert/strict';
import { recommend, pmi, beta, pairsOf } from '../src/recommend.ts';

const seeded = (s = 7) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const stats = [
  { id: 'pitch', uses: 40, ok: 30, bad: 4, lastDays: 1 },
  { id: 'brand', uses: 40, ok: 28, bad: 6, lastDays: 2 },
  { id: 'copy', uses: 20, ok: 6, bad: 10, lastDays: 30 },
  { id: 'legal', uses: 10, ok: 8, bad: 1, lastDays: 60 },
  { id: 'new', uses: 0, ok: 0, bad: 0, lastDays: 0 },
];
test('ของที่ใช้คู่กันบ่อยขึ้นก่อน', () => { const r = recommend(['pitch'], stats, [{ a: 'pitch', b: 'brand', n: 25 }], [], 60, 5, seeded()); assert.equal(r[0].id, 'brand'); assert.match(r[0].why, /pitch/); assert.ok(!r.some((x) => x.id === 'pitch')); });
test('ลูกศรในโครงสร้างช่วยตอนยังไม่มีข้อมูล', () => { const r = recommend(['pitch'], stats, [], [{ a: 'pitch', b: 'legal', n: 1 }], 0, 5, seeded()); assert.equal(r[0].id, 'legal'); });
test('PMI ไม่ติดลบ และ Beta อยู่ในช่วง 0–1', () => { assert.equal(pmi(0, 50, 50, 60), 0); assert.ok(pmi(20, 20, 20, 100) > 1); const r = seeded(3); for (let i = 0; i < 200; i++) { const x = beta(2, 5, r); assert.ok(x > 0 && x < 1); } });
test('ค่าเฉลี่ย Beta(31,5) ใกล้ 0.86', () => { const r = seeded(11); let s = 0; for (let i = 0; i < 4000; i++) s += beta(31, 5, r); assert.ok(Math.abs(s / 4000 - 31 / 36) < 0.02); });
test('คู่ไม่ซ้ำ', () => assert.deepEqual(pairsOf(['b', 'a', 'b', 'c']), [['a', 'b'], ['a', 'c'], ['b', 'c']]));
