// BUG-008: ส่งเหตุการณ์เดิมซ้ำต้องได้กุญแจเดิม แต่ข้อมูลคนละเหตุการณ์ต้องไม่ถูกทิ้ง
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventKey } from '../src/hookkey.ts';
const key = (b: any, h: Record<string, string> = {}) => eventKey(new Headers(h), b, JSON.stringify(b));

test('ส่งซ้ำได้กุญแจเดิม', () => {
  assert.equal(key({ id: 'x1', status: 'paid' }), key({ id: 'x1', status: 'paid' }));
  assert.equal(key({ id: 'evt_1', pending: 2 }), key({ id: 'evt_1', pending: 1 }));
  const line = (again: boolean) => key({ events: [{ webhookEventId: 'L1', deliveryContext: { isRedelivery: again } }] }); assert.equal(line(false), line(true));
  assert.equal(key({ a: 1 }, { 'x-github-delivery': 'd1' }), key({ a: 2 }, { 'x-github-delivery': 'd1' }));
});
test('คนละเหตุการณ์ไม่ชนกัน และผู้ส่งที่ไม่บอกรหัสเก็บทุกครั้ง', () => {
  assert.notEqual(key({ id: 'order-1', status: 'new' }), key({ id: 'order-1', status: 'paid' }));
  assert.notEqual(key({ events: [{ webhookEventId: 'L1' }] }), key({ events: [{ webhookEventId: 'L2' }] }));
  for (const b of [{ title: 'สวัสดี' }, { id: '' }, { events: [] }, { events: [{ webhookEventId: 'L1' }, {}] }, null, 5]) assert.equal(key(b), null);
});
