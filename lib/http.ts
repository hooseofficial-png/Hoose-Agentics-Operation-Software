import { NextResponse } from 'next/server';
import { currentUser, sameOrigin } from './auth';
export const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { 'cache-control': 'no-store' } });
// ตรวจผู้ใช้ และ (ถ้าเขียน) ตรวจว่ามาจากเว็บเราเอง
export async function guard(req: Request, write = false) {
  if (write && !(await sameOrigin(req))) return { res: json({ error: 'origin' }, 403) };
  const user = await currentUser(); if (!user) return { res: json({ error: 'signin' }, 401) };
  return { user };
}
export const body = async (req: Request) => { try { const b = await req.json(); return b && typeof b === 'object' ? b : {}; } catch { return {}; } };
