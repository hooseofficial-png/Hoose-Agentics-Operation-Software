// กุญแจกันเหตุการณ์ซ้ำของ Webhook ทั่วไป: ใช้เฉพาะเมื่อผู้ส่งบอกรหัสเหตุการณ์ · ไม่บอก = null เก็บทุกครั้ง เพราะข้อความเหมือนกันอาจเป็นคนละเหตุการณ์
import { createHash } from 'node:crypto';
const HEAD = ['webhook-id', 'svix-id', 'x-github-delivery', 'idempotency-key'];
const text = (x: unknown) => (typeof x === 'string' || typeof x === 'number') && String(x).trim() ? String(x) : '';
export function eventKey(head: { get(name: string): string | null }, body: any, raw: string): string | null {
  const sum = (kind: string, v: string) => createHash('sha256').update(kind + '|' + v).digest('hex');
  for (const h of HEAD) { const v = text(head.get(h)); if (v) return sum(h, v); }
  if (!body || typeof body !== 'object') return null;
  // LINE ส่งซ้ำด้วยรหัสเดิมแต่เปลี่ยนค่า isRedelivery
  const line = Array.isArray(body.events) ? body.events.map((e: any) => text(e?.webhookEventId)) : []; if (line.length && line.every(Boolean)) return sum('line', line.join(','));
  const id = text(body.id); if (!id) return null;
  // Stripe ใช้ evt_… ต่อหนึ่งเหตุการณ์ · ระบบอื่น id อาจเป็นรหัสลูกค้าหรือออเดอร์ที่ส่งหลายสถานะ จึงถือว่าซ้ำเมื่อเนื้อหาเหมือนกันด้วย
  return /^evt_/.test(id) ? sum('evt', id) : sum('same', raw);
}
