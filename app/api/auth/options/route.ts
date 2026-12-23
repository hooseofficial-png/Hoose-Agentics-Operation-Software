// หน้าเข้าสู่ระบบถามก่อนว่าอะไรใช้ได้จริง จะได้ไม่โชว์ปุ่มที่กดแล้วไม่ทำงาน
import { json, run } from '@/lib/http';
import { db } from '@/lib/db';
import { creds } from '@/lib/oauth';
import { settings } from '@/server/src/account';
import { mailReady } from '@/server/src/mail';
export const dynamic = 'force-dynamic';
export const GET = () => run(async () => { const c = creds('google'); return json({ signup: (await settings(db)).signup_open, google: !!(c.id && c.secret), mail: mailReady(process.env as any) }); });
