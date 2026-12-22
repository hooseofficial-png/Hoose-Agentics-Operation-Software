import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { all } from '@/lib/db';
import { Shell } from '../components/Shell';
import { Sandbox } from './Sandbox';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const u = await currentUser(); if (!u) redirect('/login');
  const prices = Object.fromEntries((await all('select id, credits from eco_ai_actions')).map((r) => [r.id, r.credits]));
  const plan = (await all('select can_create from eco_plans where id = $1', [u.plan]))[0];
  return <Shell user={u} page="/sandbox"><Sandbox prices={prices} canCreate={!!plan?.can_create} /></Shell>;
}
