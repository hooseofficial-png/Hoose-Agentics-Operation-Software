// เฉพาะบัญชีเจ้าของ: ดูคนที่สมัคร เปิดหรือปิดรับสมัคร จำนวนต่อวัน และชื่อกับอีเมลติดต่อในหน้าข้อตกลง
import { json, guard, body, run } from '@/lib/http';
import { db } from '@/lib/db';
import { creds } from '@/lib/oauth';
import { settings, saveSettings, overview } from '@/server/src/account';
import { mailReady } from '@/server/src/mail';
const own = async (req: Request, write = false) => { const g = await guard(req, write); return g.res ?? (g.user!.plan !== 'owner' ? json({ error: 'owner', say: 'เฉพาะเจ้าของระบบ' }, 403) : null); };
export const GET = (req: Request) => run(async () => { const no = await own(req); if (no) return no; const c = creds('google'); return json({ settings: await settings(db), ...(await overview(db)), google: !!(c.id && c.secret), mail: mailReady(process.env as any) }); });
export const POST = (req: Request) => run(async () => { const no = await own(req, true); if (no) return no; return json({ ok: true, settings: await saveSettings(db, await body(req)) }); });
