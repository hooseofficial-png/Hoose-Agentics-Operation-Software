import { json, body } from '@/lib/http';
import { signUp, okEmail, okPass, startSession, sameOrigin } from '@/lib/auth';
export async function POST(req: Request) {
  if (!(await sameOrigin(req))) return json({ error: 'origin' }, 403);
  const b = await body(req), email = String(b.email ?? '').trim(), name = String(b.name ?? '').trim(), pw = String(b.password ?? '');
  if (!okEmail(email)) return json({ error: 'อีเมลไม่ถูกต้อง' }, 400);
  if (!okPass(pw)) return json({ error: 'รหัสผ่านต้องยาว 8 ตัวขึ้นไป' }, 400);
  const id = await signUp(email, name, pw); if (!id) return json({ error: 'อีเมลนี้สมัครแล้ว ลองเข้าสู่ระบบ' }, 409);
  await startSession(id); return json({ ok: true });
}
