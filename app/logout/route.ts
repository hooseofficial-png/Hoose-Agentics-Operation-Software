import { NextResponse } from 'next/server';
import { endSession } from '@/lib/auth';
export async function GET(req: Request) { await endSession(); return NextResponse.redirect(new URL(new URL(req.url).searchParams.get('next') === 'guard' ? '/login?msg=guard' : '/login', req.url), 303); }
