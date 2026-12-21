// ตัวอย่างวางใน Next.js · เปลี่ยน currentUser / canUseWorkspace เป็นระบบล็อกอินจริงของแอป
import { NextResponse } from 'next/server';
import { think, type Action } from '@/server/src/brain';
import { db } from '@/lib/db';
import { currentUser, canUseWorkspace } from '@/lib/auth';

const HTTP: Record<string, number> = { off: 503, plan: 403, credits: 402, budget: 503, duplicate: 409, too_long: 413, empty: 400, bad_file: 400, unknown_action: 400, no_account: 403 };
export async function POST(req: Request) {
  const user = await currentUser(req); if (!user) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const b = await req.json().catch(() => null); if (typeof b?.text !== 'string' || typeof b?.requestId !== 'string') return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  if (b.workspaceId && !(await canUseWorkspace(user.id, b.workspaceId))) return NextResponse.json({ error: 'workspace' }, { status: 403 });
  const r = await think(db, process.env as any, { requestId: user.id + ':' + b.requestId, accountId: user.id, workspaceId: b.workspaceId, action: b.action as Action, text: b.text, context: b.context, files: b.files });
  return r.ok ? NextResponse.json(r) : NextResponse.json({ error: r.reason }, { status: HTTP[r.reason] ?? 502 });
}
