'use client';
// แถบบนสุดสำหรับบัญชีที่ยังไม่ยืนยันอีเมล · หายไปเมื่อยืนยันแล้ว
import { useEffect, useState } from 'react';
import { toast } from './fx';
export function VerifyBar() {
  const [can, setCan] = useState<{ google: boolean; mail: boolean } | null>(null), [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  useEffect(() => { fetch('/api/auth/options', { cache: 'no-store' }).then((r) => r.ok ? r.json() : null).then(setCan, () => {}); }, []);
  const send = async () => { setBusy(true); const r = await fetch('/api/auth/verify/send', { method: 'POST' }).catch(() => null), j = await r?.json().catch(() => ({})); setBusy(false); if (r?.status === 409) { location.reload(); return; } if (!r?.ok) { toast(j?.say ?? 'ส่งอีเมลไม่สำเร็จ ลองใหม่', 'bad'); return; } setSent(true); toast('ส่งลิงก์ไปที่อีเมลแล้ว เช็กกล่องจดหมายและ Spam'); };
  const b: React.CSSProperties = { minHeight: 32, padding: '0 14px', borderRadius: 999, border: '1px solid #D9D0F5', background: '#fff', color: '#18181B', font: 'inherit', fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', textDecoration: 'none' };
  return <div role="status" data-verify="1" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 12px', alignItems: 'center', justifyContent: 'center', padding: '8px 20px', background: '#F0EEFB', color: '#18181B', font: "13px/1.45 Inter,'Noto Sans Thai',system-ui,sans-serif" }}>
    <span>{can && !can.mail && !can.google ? 'ยืนยันอีเมลเพื่อรับ 100 credits ฟรีและอัปโหลดไฟล์ · ระบบยืนยันกำลังจะเปิด' : 'ยืนยันอีเมลเพื่อรับ 100 credits ฟรีและอัปโหลดไฟล์'}</span>
    {can?.mail && <button style={b} disabled={busy || sent} onClick={send}>{busy ? 'กำลังส่ง…' : sent ? 'ส่งแล้ว' : 'ส่งลิงก์ยืนยัน'}</button>}{can?.google && <a style={b} href="/api/auth/google">ยืนยันด้วย Google</a>}
  </div>;
}
