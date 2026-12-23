'use client';
// ตั้งรหัสใหม่จากลิงก์ในอีเมล · token อยู่หลัง # ไม่ถูกส่งไปกับการเปิดหน้า
import '../globals.css';
import { useState } from 'react';
import { AuthCard, post } from '../components/AuthCard';
import { useLinkToken } from '../components/linkToken';
export default function Reset() {
  const token = useLinkToken(), [pw, setPw] = useState(''), [again, setAgain] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const send = async (e: React.FormEvent) => { e.preventDefault(); setErr(''); if (pw !== again) { setErr('รหัสผ่านสองช่องไม่ตรงกัน'); return; } setBusy(true); const r = await post('/api/auth/reset', { token, password: pw }); if (r.ok) { location.href = '/login?msg=reset'; return; } setBusy(false); setErr(r.b.say); };
  return (<AuthCard sub="ตั้งรหัสผ่านใหม่">
    {token === null ? <p className="mut">กำลังเปิด…</p> : !token ? <p>ลิงก์นี้ไม่ครบ เปิดจากปุ่มในอีเมลอีกครั้ง หรือ<a href="/login">ขอลิงก์ใหม่</a></p> : <form onSubmit={send} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <label>รหัสผ่านใหม่ (8 ตัวขึ้นไป)<input className="inp" type="password" required minLength={8} maxLength={200} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" autoFocus /></label>
      <label>ใส่อีกครั้ง<input className="inp" type="password" required minLength={8} maxLength={200} value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" /></label>
      {err && <span role="alert" className="err">{err}</span>}
      <button className="btn" disabled={busy} style={{ minHeight: 46 }}>{busy ? 'กำลังบันทึก…' : 'บันทึกรหัสใหม่'}</button>
      <p className="mut" style={{ margin: 0, fontSize: 12 }}>บันทึกแล้วทุกเครื่องที่เข้าสู่ระบบอยู่จะต้องเข้าใหม่</p>
    </form>}
  </AuthCard>);
}
