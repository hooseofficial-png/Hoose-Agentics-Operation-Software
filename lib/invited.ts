import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { currentUser } from './auth';
export async function invited() { const c = (await cookies()).get('eco_join')?.value; if (c && /^[A-Z0-9]{6,8}$/.test(c) && await currentUser()) redirect('/join/' + c); }
