// GHOLA (Agentic Training Labs): ฐานข้อมูล ความลับ และ session ของตัวเอง · ไม่มีค่า = GHOLA หยุด ไม่ไปใช้ของแอปอื่น
import pg from 'pg';
import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { sameOrigin } from './origin';
import { Err } from '@/server/src/ghola/store';
import { openSession, closeSession, userBy, DAYS, type GEnv } from '@/server/src/ghola/account';
export const GHOLA = 'ghola_s';
const e = process.env, g = globalThis as unknown as { __gholaPool?: pg.Pool };
const dsn = (u: string) => u.replace(/([?&])sslmode=(require|prefer|verify-ca)\b/, '$1sslmode=verify-full');
export function gholaDb(): pg.Pool { if (!e.GHOLA_DATABASE_URL) throw new Err(503, 'maintenance', 'GHOLA กำลังปรับปรุง กลับมาใหม่อีกสักครู่'); return g.__gholaPool ??= new pg.Pool({ connectionString: dsn(e.GHOLA_DATABASE_URL), max: 5, idleTimeoutMillis: 10_000 }); }
export const gholaEnv = (): GEnv => ({ ANTHROPIC_API_KEY: e.GHOLA_ANTHROPIC_API_KEY, ANTHROPIC_BASE_URL: e.ANTHROPIC_BASE_URL, SECRET: e.GHOLA_SECRET, OWNER: e.GHOLA_OWNER_EMAIL });
export const gholaMail = () => ({ RESEND_API_KEY: e.GHOLA_RESEND_API_KEY, MAIL_FROM: e.GHOLA_MAIL_FROM, RESEND_BASE_URL: e.RESEND_BASE_URL });
export const reply = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { 'cache-control': 'no-store' } });
// ข้อผิดพลาดที่ตั้งใจได้ status และข้อความไทย · ที่ไม่คาดคิดไม่หลุดรายละเอียด
export async function safe(f: () => Promise<Response>) { try { return await f(); } catch (x: any) { if (typeof x?.status === 'number' && x.code) return reply({ error: x.code, say: x.message }, x.status); console.error('[ghola]', x?.message ?? x); return reply({ error: 'server', say: 'ระบบขัดข้อง ลองใหม่อีกครั้ง' }, 500); } }
export async function fromSelf(req: Request) { if (!(await sameOrigin(req))) throw new Err(403, 'origin', 'คำขอไม่ได้มาจากเว็บนี้'); }
export async function gholaUser() { const u = await userBy(gholaDb(), (await cookies()).get(GHOLA)?.value); if (!u) throw new Err(401, 'signin', 'เข้าสู่ระบบก่อน'); return u; }
export async function gholaIn(id: string) { const t = await openSession(gholaDb(), id, (await headers()).get('user-agent') ?? ''); (await cookies()).set(GHOLA, t, { httpOnly: true, secure: e.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: DAYS * 86400 }); }
export async function gholaOut() { const c = await cookies(), t = c.get(GHOLA)?.value; if (t) await closeSession(gholaDb(), t); c.delete(GHOLA); }
export const gholaSite = (req: Request) => (e.GHOLA_URL ?? (e.VERCEL_ENV === 'production' && e.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + e.VERCEL_PROJECT_PRODUCTION_URL : new URL(req.url).origin)).replace(/\/+$/, '');
