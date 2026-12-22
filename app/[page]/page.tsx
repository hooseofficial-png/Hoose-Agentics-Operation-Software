import { redirect, notFound } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { Proto } from '../x/Proto';
export const dynamic = 'force-dynamic';
const PAGES = new Set(['Main', 'Sandbox', 'Structure', 'Data', 'Library', 'Problems', 'Jobs', 'Account', 'ApiKeys', 'Connect', 'Collection', 'ClaudeLink']);
export default async function Page({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params, name = decodeURIComponent(page).replace(/\.dc\.html$/, '');
  if (!PAGES.has(name)) notFound();
  const u = await currentUser(); if (!u) redirect('/login');
  return <Proto name={name} user={{ id: u.id, owner: u.plan === 'owner' }} />;
}
