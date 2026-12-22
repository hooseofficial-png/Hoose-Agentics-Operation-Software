import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { Shell } from '../components/Shell';
import { Library } from './Library';
export const dynamic = 'force-dynamic';
export default async function Page() { const u = await currentUser(); if (!u) redirect('/login'); return <Shell user={u} page="/library"><Library /></Shell>; }
