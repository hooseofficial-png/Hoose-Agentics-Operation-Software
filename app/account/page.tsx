import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { Shell } from '../components/Shell';
import { Account } from './Account';
export const dynamic = 'force-dynamic';
export default async function Page() { const u = await currentUser(); if (!u) redirect('/login'); return <Shell user={u} page="/account"><Account owner={u.plan === 'owner'} /></Shell>; }
