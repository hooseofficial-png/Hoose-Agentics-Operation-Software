// เรท USD → บาท จาก Frankfurter (ฟรี ไม่ใช้ key ส่งแค่ชื่อสกุลเงิน) · จำไว้ 12 ชม.
// ดึงไม่ได้ใช้เรทล่าสุดที่เคยได้ · ไม่เคยได้เลยคืน null แล้วหน้าจอแสดงแยกสกุลตามจริง ห้ามเดาเรท
export type Fx = { rate: number; date: string };
const URL_ = 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=THB';
let seen: (Fx & { at: number }) | null = null, tried = -Infinity;

export async function usdThb(get: typeof fetch = fetch, now = Date.now()): Promise<Fx | null> {
  // ของใหม่พอ หรือเพิ่งลองไม่ถึง 10 นาที = ไม่ยิงซ้ำ
  if (!(seen && now - seen.at < 12 * 3600_000) && now - tried >= 600_000) {
    tried = now;
    try {
      const r = await get(URL_, { signal: AbortSignal.timeout(3000) }), j: any = await r.json(), rate = Number(j?.rates?.THB);
      if (r.ok && rate > 0) seen = { rate, date: String(j.date ?? ''), at: now };
    } catch { /* ใช้ของเดิม */ }
  }
  return seen && { rate: seen.rate, date: seen.date };
}
