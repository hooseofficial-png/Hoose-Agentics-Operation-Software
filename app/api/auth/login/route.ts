import { json, body } from '@/lib/http';
import { logIn, sameOrigin } from '@/lib/auth';
export async function POST(req: Request) {
  if (!(await sameOrigin(req))) return json({ error: 'origin' }, 403);
  const b = await body(req), r = await logIn(String(b.email ?? '').trim(), String(b.password ?? ''));
  return r === 'ok' ? json({ ok: true }) : json({ error: r === 'locked' ? 'ลองผิดหลายครั้ง รอ 15 นาทีแล้วลองใหม่' : 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' }, r === 'locked' ? 429 : 401);
}
