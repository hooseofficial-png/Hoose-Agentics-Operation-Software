import { NextResponse } from 'next/server';
import { currentUser, sameOrigin } from './auth';
import { Err } from '@/server/src/space';
export const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { 'cache-control': 'no-store' } });
// ตรวจผู้ใช้ และ (ถ้าเขียน) ตรวจว่ามาจากเว็บเราเอง
export async function guard(req: Request, write = false, who = () => currentUser()) {
  if (write && !(await sameOrigin(req))) return { res: json({ error: 'origin' }, 403) };
  const user = await who(); if (!user) return { res: json({ error: 'signin' }, 401) };
  return { user };
}
export const body = async (req: Request) => { try { const b = await req.json(); return b && typeof b === 'object' ? b : {}; } catch { return {}; } };
// ห่อ endpoint: ข้อผิดพลาดที่ตั้งใจ (Err) ได้ status และข้อความไทย · ที่ไม่คาดคิดได้ 500 และลง log โดยไม่หลุดรายละเอียด
export async function run(f: () => Promise<Response>) {
  try { return await f(); } catch (e: any) {
    if (e instanceof Err) return json({ error: e.code, say: e.message, ...(e.extra ?? {}) }, e.status);
    console.error('[api]', e?.message ?? e); return json({ error: 'server', say: 'ระบบขัดข้อง ลองใหม่อีกครั้ง' }, 500);
  }
}
