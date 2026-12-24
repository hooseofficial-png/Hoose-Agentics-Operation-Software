import { test } from 'node:test';
import assert from 'node:assert/strict';
import { usdThb } from '../src/fx.ts';

const H = 3600_000, ok = (rate: number) => (async () => new Response(JSON.stringify({ date: '2026-01-02', rates: { THB: rate } }))) as typeof fetch;
const down = (async () => { throw new Error('offline'); }) as typeof fetch;

test('เรทบาท: ไม่เคยดึงได้ = null · ดึงได้แล้วจำไว้ · ล่มทีหลังใช้ของเดิม · ค่าผิดไม่รับ', async () => {
  assert.equal(await usdThb(down, 0), null);
  assert.equal(await usdThb(ok(33), 60_000), null); // เพิ่งลอง ยังไม่ยิงซ้ำ
  assert.deepEqual(await usdThb(ok(33), H), { rate: 33, date: '2026-01-02' });
  assert.equal((await usdThb(ok(40), 2 * H))!.rate, 33);
  assert.equal((await usdThb(down, 20 * H))!.rate, 33);
  assert.equal((await usdThb(ok(0), 21 * H))!.rate, 33);
  assert.equal((await usdThb(ok(34), 22 * H))!.rate, 34);
});
