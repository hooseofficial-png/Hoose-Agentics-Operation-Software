import { redirect, notFound } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { one } from '@/lib/db';
import { door } from '@/lib/door';
import { invited } from '@/lib/invited';
import { Proto } from '../x/Proto';
import { PATHS, oldPath, pageOf } from '@/lib/pages';
export const dynamic = 'force-dynamic';
const PAGES = new Set(['Main', 'Sandbox', 'Structure', 'Data', 'Library', 'Office', 'Problems', 'Jobs', 'Account', 'Connect', 'Collection', 'ClaudeLink']);
export default async function Page({ params, searchParams }: { params: Promise<{ page: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { page } = await params; let slug = ''; try { slug = decodeURIComponent(page); } catch { notFound(); }
  // ลิงก์เดิม /Main.dc.html ยังใช้ได้: พาไปลิงก์สั้นพร้อม query เดิม
  const to = oldPath(slug); if (to) { const q = new URLSearchParams(); for (const [k, v] of Object.entries(await searchParams)) for (const x of [v ?? []].flat()) q.append(k, x); redirect(to + (q.size ? '?' + q : '')); }
  const name = pageOf(slug); if (!name) notFound();
  // หน้า API Keys เดิมเป็นภาพต้นแบบ ปิดไว้จนกว่าจะมีระบบจริง · แอปที่เชื่อมอยู่หน้า Connect
  if (name === 'ApiKeys') redirect(PATHS.Connect);
  // เจ้าของสั่งปิด Sandbox (23 ธ.ค.) จนกว่าจะสั่งเปิด · โค้ดและข้อมูลยังอยู่ ลบบรรทัดนี้เพื่อเปิดใหม่ (และคืนเมนูใน Top.dc.html)
  if (name === 'Sandbox') redirect(PATHS.Library);
  if (!PAGES.has(name)) notFound();
  const u = await currentUser(); if (!u) redirect(await door());
  await invited();
  // บัญชีใหม่: สร้าง Workspace หรือเข้าร่วมด้วย Party Code ก่อนเข้าแอป
  const has = await one("select 1 from eco_app_state where account_id = $1 and (jsonb_array_length(coalesce(data->'list', '[]')) > 0 or data->>'cur' like 'p\\_%')", [u.id]);
  if (!has) redirect('/start');
  // บัญชีที่สมัครไม่เกิน 1 วันเห็นทัวร์เองครั้งแรกที่เปิด Overview (app/x/Tour.tsx)
  const fresh = !!(await one("select 1 from eco_users where id = $1 and created_at > now() - interval '1 day'", [u.id]));
  return <Proto name={name} user={{ id: u.id, owner: u.plan === 'owner', fresh }} />;
}
