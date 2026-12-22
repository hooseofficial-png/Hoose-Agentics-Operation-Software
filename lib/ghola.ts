// GHOLA (Agentic Training Labs) ใช้ session ของตัวเอง แยกจาก QUARK: ออกจากแอปหนึ่ง อีกแอปไม่หลุด
// บัญชี (อีเมล รหัสผ่าน credits) เป็นชุดเดียวกัน
import { cookies } from 'next/headers';
import { currentUser, startSession, endSession } from './auth';
export const GHOLA = 'ghola_s'; const OUT = 'ghola_out';
const opt = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/', maxAge: 30 * 86400 };
export const gholaUser = () => currentUser(GHOLA);
export async function gholaIn(userId: string) { await startSession(userId, GHOLA); (await cookies()).delete(OUT); }
export async function gholaOut() { await endSession(GHOLA); (await cookies()).set(OUT, '1', opt); }
// ล็อกอิน QUARK อยู่แล้ว เปิด GHOLA ได้เลยไม่ต้องใส่รหัสซ้ำ ยกเว้นเพิ่งกดออกจาก GHOLA เอง
export async function gholaOpen() { if (await gholaUser() || (await cookies()).get(OUT)) return; const u = await currentUser(); if (u) await startSession(u.id, GHOLA); }
