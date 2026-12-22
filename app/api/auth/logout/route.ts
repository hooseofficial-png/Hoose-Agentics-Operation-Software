import { json } from '@/lib/http';
import { endSession, sameOrigin } from '@/lib/auth';
export async function POST(req: Request) { if (!(await sameOrigin(req))) return json({ error: 'origin' }, 403); await endSession(); return json({ ok: true }); }
