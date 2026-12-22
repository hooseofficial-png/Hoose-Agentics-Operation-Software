import { NextResponse } from 'next/server';
import { endSession } from '@/lib/auth';
export async function GET(req: Request) { await endSession(); return NextResponse.redirect(new URL(({ guard: '/login?msg=guard', ghola: '/login?next=/ghola', quasar: '/login?next=/ghola' } as Record<string, string>)[new URL(req.url).searchParams.get('next') ?? ''] ?? '/login', req.url), 303); }
