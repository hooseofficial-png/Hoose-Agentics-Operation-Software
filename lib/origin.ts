// คำขอที่เปลี่ยนข้อมูลต้องมาจากเว็บเราเอง · ไม่มีการเข้าฐานข้อมูล
export async function sameOrigin(req: Request) { const o = req.headers.get('origin'); if (!o) return true; try { return new URL(o).host === new URL(req.url).host || new URL(o).host === req.headers.get('host'); } catch { return false; } }
export const ipOf = (h: { get(n: string): string | null }) => { const ip = (h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0] ?? 'local').trim(); return ip.includes(':') && !ip.includes('.') ? ip.split(':').slice(0, 4).join(':') : ip; };
