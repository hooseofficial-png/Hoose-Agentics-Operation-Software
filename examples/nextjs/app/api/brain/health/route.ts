// หน้าตั้งค่าบัญชีใช้แสดงสถานะ "เชื่อมแล้ว / ยังไม่เชื่อม" · เจ้าของเท่านั้น
import { NextResponse } from 'next/server';
import { health } from '@/server/src/brain';
import { db } from '@/lib/db';
import { currentUser } from '@/lib/auth';
export async function GET(req: Request) {
  const user = await currentUser(req), me = user && (await db.query('select plan from eco_accounts where id = $1', [user.id])).rows[0];
  return me?.plan === 'owner' ? NextResponse.json(await health(db, process.env as any)) : NextResponse.json({ error: 'owner_only' }, { status: 403 });
}
