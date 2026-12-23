// การเชื่อม Agent จากแอปอื่นพักไว้ตามคำสั่งเจ้าของ (AGENTS.md 23 ธ.ค. 2026: QUARK FIRST) · QUARK ใช้ Agent ภายในเท่านั้น
// ลิงก์เดิมในฐานข้อมูลไม่ถูกแตะ · ไม่เรียกโมดูลหรือฐานของ GHOLA
import { json, guard, run } from '@/lib/http';
const paused = (req: Request) => run(async () => { const g = await guard(req, req.method !== 'GET'); return g.res ?? json({ error: 'paused', say: 'การเชื่อม Agent จากแอปอื่นยังไม่เปิดใช้ · ใช้ Agent ในหน้า Agents ได้ตามปกติ' }, 503); });
export { paused as GET, paused as POST };
