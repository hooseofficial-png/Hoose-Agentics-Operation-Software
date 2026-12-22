// แนะนำของที่ควรใส่ Pool ต่อ · ไม่เรียก LLM จึงไม่เสีย credits (ดู research/03-recommendation-algorithm.md)
export type Stat = { id: string; uses: number; ok: number; bad: number; lastDays: number };
export type Pair = { a: string; b: string; n: number };
export type Rec = { id: string; score: number; why: string };
export const W = { pmi: 0.45, beta: 0.25, fresh: 0.15, prior: 0.15 };
const HALF = 14, LAMBDA = Math.LN2 / HALF;

// สุ่มจาก Beta(a, b) ด้วย Gamma (Marsaglia–Tsang) · ส่ง rand เข้ามาเพื่อทดสอบได้
const gamma = (k: number, rand: () => number): number => {
  if (k < 1) return gamma(k + 1, rand) * Math.pow(rand(), 1 / k);
  const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) { let x, v; do { const u1 = rand() || 1e-12, u2 = rand(); x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); v = 1 + c * x; } while (v <= 0); v = v ** 3; const u = rand(); if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v; }
};
export const beta = (a: number, b: number, rand = Math.random) => { const x = gamma(a, rand), y = gamma(b, rand); return x / (x + y); };

// PMI ที่ตัดค่าติดลบ พร้อม +1 กันข้อมูลน้อย · total = จำนวนผลงานที่ยอมรับทั้งหมด
export const pmi = (nab: number, na: number, nb: number, total: number) => Math.max(0, Math.log(((nab + 1) * (total + 1)) / ((na + 1) * (nb + 1))));

export function recommend(pool: string[], stats: Stat[], pairs: Pair[], links: Pair[], total: number, k = 5, rand = Math.random): Rec[] {
  const inPool = new Set(pool), by = new Map(stats.map((s) => [s.id, s])), key = (a: string, b: string) => (a < b ? a + '|' + b : b + '|' + a);
  const co = new Map(pairs.map((p) => [key(p.a, p.b), p.n])), arrow = new Set(links.map((l) => l.a + '>' + l.b));
  return stats.filter((s) => !inPool.has(s.id)).map((s) => {
    let best = 0, from = ''; for (const i of pool) { const p = pmi(co.get(key(i, s.id)) ?? 0, by.get(i)?.ok ?? 0, s.ok, total); if (p > best) { best = p; from = i; } }
    const th = beta(s.ok + 1, s.bad + 1, rand), fr = Math.exp(-LAMBDA * s.lastDays), pr = pool.some((i) => arrow.has(i + '>' + s.id)) ? 1 : 0;
    const score = W.pmi * Math.min(1, best / 3) + W.beta * th + W.fresh * fr + W.prior * pr;
    return { id: s.id, score, why: pr ? 'ส่งงานต่อจากของใน Pool ตามโครงสร้าง' : best > 0 ? 'มักใช้คู่กับ ' + from : 'ยังใหม่ ลองดู' };
  }).sort((a, b) => b.score - a.score).slice(0, k);
}

// อัปเดตค่านับคู่หลังผลงานถูกยอมรับ · O(k²) ต่อผลงาน
export const pairsOf = (items: string[]): [string, string][] => { const u = [...new Set(items)].sort(), out: [string, string][] = []; for (let i = 0; i < u.length; i++) for (let j = i + 1; j < u.length; j++) out.push([u[i], u[j]]); return out; };
