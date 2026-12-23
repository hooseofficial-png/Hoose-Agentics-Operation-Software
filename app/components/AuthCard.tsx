// กรอบหน้าเข้าสู่ระบบ ตั้งรหัสใหม่ และยืนยันอีเมล
import { Logo } from './Logo';
export function AuthCard({ sub, children }: { sub: string; children: React.ReactNode }) {
  return (<main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
    <section className="card" style={{ width: '100%', maxWidth: 400, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Logo size={36} /><div><div style={{ fontWeight: 600, fontSize: 17 }}>QUARK</div><div className="mut" style={{ fontSize: 12 }}>{sub}</div></div></div>
      {children}
    </section>
  </main>);
}
export const post = async (url: string, b: unknown): Promise<{ ok: boolean; b: any }> => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).catch(() => null), j = await r?.json().catch(() => null); return { ok: !!r?.ok, b: { ...j, say: j?.say ?? 'ต่อระบบไม่ได้ ลองใหม่' } }; };
