import { redirect, notFound } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { one } from '@/lib/db';
import { invited } from '@/lib/invited';
import { Proto } from '../x/Proto';
export const dynamic = 'force-dynamic';
const PAGES = new Set(['Main', 'Sandbox', 'Structure', 'Data', 'Library', 'Office', 'Problems', 'Jobs', 'Account', 'Connect', 'Collection', 'ClaudeLink']);
export default async function Page({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params, name = decodeURIComponent(page).replace(/\.dc\.html$/, '');
  // หน้า API Keys เดิมเป็นภาพต้นแบบ ปิดไว้จนกว่าจะมีระบบจริง · แอปที่เชื่อมอยู่หน้า Connect
  if (name === 'ApiKeys') redirect('/Connect.dc.html');
  // เจ้าของสั่งปิด Sandbox (23 ธ.ค.) จนกว่าจะสั่งเปิด · โค้ดและข้อมูลยังอยู่ ลบบรรทัดนี้เพื่อเปิดใหม่ (และคืนเมนูใน Top.dc.html)
  if (name === 'Sandbox') redirect('/Library.dc.html');
  if (!PAGES.has(name)) notFound();
  const u = await currentUser(); if (!u) redirect('/login');
  await invited();
  // บัญชีใหม่: สร้าง Workspace หรือเข้าร่วมด้วย Party Code ก่อนเข้าแอป
  const has = await one("select 1 from eco_app_state where account_id = $1 and (jsonb_array_length(coalesce(data->'list', '[]')) > 0 or data->>'cur' like 'p\\_%')", [u.id]);
  if (!has) redirect('/start');
  return <Proto name={name} user={{ id: u.id, owner: u.plan === 'owner' }} />;
}
