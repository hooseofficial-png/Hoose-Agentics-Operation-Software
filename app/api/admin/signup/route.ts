// เฉพาะบัญชีเจ้าของ: ดูคนที่สมัคร เปิดหรือปิดรับสมัคร จำนวนต่อวัน และชื่อกับอีเมลติดต่อในหน้าข้อตกลง
import { json, run } from '@/lib/http';
import { ownerOnly, ownerDoes } from '@/lib/owner';
import { db } from '@/lib/db';
import { creds } from '@/lib/oauth';
import { settings, saveSettings, overview } from '@/server/src/account';
import { mailReady } from '@/server/src/mail';
export const GET = (req: Request) => run(async () => { const g = await ownerOnly(req); if (g.res) return g.res; const c = creds('google'); return json({ settings: await settings(db), ...(await overview(db)), google: !!(c.id && c.secret), mail: mailReady(process.env as any) }); });
export const POST = (req: Request) => run(async () => { const g = await ownerDoes(req); if (g.res) return g.res; return json({ ok: true, settings: await saveSettings(db, g.b) }); });
