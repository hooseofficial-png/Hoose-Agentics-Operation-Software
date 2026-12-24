// กรอบหน้าตั้งรหัสใหม่ ยืนยันอีเมล และคำเชิญ
import { Shell } from './Quark';
export function AuthCard({ sub, children }: { sub: string; children: React.ReactNode }) {
  return (<Shell><div className="qk-form"><h1>{sub}</h1>{children}</div></Shell>);
}
export const post = async (url: string, b: unknown): Promise<{ ok: boolean; b: any }> => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).catch(() => null), j = await r?.json().catch(() => null); return { ok: !!r?.ok, b: { ...j, say: j?.say ?? 'ต่อระบบไม่ได้ ลองใหม่' } }; };
