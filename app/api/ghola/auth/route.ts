// เข้าสู่ระบบ สมัคร และออกจาก GHOLA · ไม่แตะ session ของ QUARK
import { json, body } from '@/lib/http';
import { logIn, signUp, okEmail, okPass, sameOrigin } from '@/lib/auth';
import { gholaIn, gholaOut } from '@/lib/ghola';
export async function POST(req: Request) {
  if (!(await sameOrigin(req))) return json({ error: 'origin', say: 'คำขอไม่ได้มาจากเว็บนี้' }, 403);
  const b = await body(req), email = String(b.email ?? '').trim(), pw = String(b.password ?? '');
  if (b.do === 'in') { const r = await logIn(email, pw, gholaIn); return r === 'ok' ? json({ ok: true }) : r === 'locked' ? json({ error: 'locked', say: 'ลองผิดหลายครั้ง รอ 15 นาทีแล้วลองใหม่' }, 429) : json({ error: 'bad', say: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' }, 401); }
  if (b.do !== 'up') return json({ error: 'do', say: 'ไม่รู้จักคำสั่งนี้' }, 400);
  if (!okEmail(email)) return json({ error: 'email', say: 'อีเมลไม่ถูกต้อง' }, 400); if (!okPass(pw)) return json({ error: 'password', say: 'รหัสผ่านต้องยาว 8 ตัวขึ้นไป' }, 400);
  const id = await signUp(email, String(b.name ?? '').trim(), pw); if (!id) return json({ error: 'exists', say: 'อีเมลนี้สมัครแล้ว ลองเข้าสู่ระบบ' }, 409);
  await gholaIn(id); return json({ ok: true }, 201);
}
export async function DELETE(req: Request) { if (!(await sameOrigin(req))) return json({ error: 'origin', say: 'คำขอไม่ได้มาจากเว็บนี้' }, 403); await gholaOut(); return json({ ok: true }); }
