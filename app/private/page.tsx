// หน้าแรกตอนเว็บปิด: เฉพาะทีมงานภายในที่ได้รับเชิญ · หน้าเข้าสู่ระบบเดิมยังอยู่ที่ /login
import '../globals.css';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { session } from '@/lib/auth';
import { creds } from '@/lib/oauth';
import { db } from '@/lib/db';
import { door, PRIVATE } from '@/lib/door';
import { HOME } from '@/lib/pages';
import { settings } from '@/server/src/account';
import { mailReady } from '@/server/src/mail';
import { Closed, type View } from './Closed';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'QUARK · เฉพาะทีมงานภายใน', robots: { index: false, follow: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ no?: string }> }) {
  const u = await session(); if (u?.access === 'in') redirect(HOME);
  if (await door() !== PRIVATE) redirect('/login');
  const c = creds('google'), { no } = await searchParams, view: View = no ? 'no' : u?.access === 'verify' ? 'verify' : u ? 'no' : 'closed';
  return <Closed view={view} email={view === 'verify' ? u!.email : ''} google={!!(c.id && c.secret)} mail={mailReady(process.env as any)} contact={(await settings(db)).contact_email} />;
}
