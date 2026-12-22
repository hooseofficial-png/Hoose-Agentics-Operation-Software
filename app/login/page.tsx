'use client';
import '../globals.css';
import { useState } from 'react';
import { Logo } from '../components/Logo';
export default function Login() {
  const [mode, setMode] = useState<'in' | 'up'>('in'), [email, setEmail] = useState(''), [name, setName] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const r = await fetch('/api/auth/' + (mode === 'in' ? 'login' : 'signup'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, name, password: pw }) }).catch(() => null);
    setBusy(false); if (r?.ok) { location.href = '/'; return; } setErr((await r?.json().catch(() => null))?.error ?? 'ต่อระบบไม่ได้ ลองใหม่');
  };
  return (<main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
    <form onSubmit={go} className="card" style={{ width: '100%', maxWidth: 400, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Logo size={36} /><div><div style={{ fontWeight: 600, fontSize: 17 }}>HOOSE Ecosystem</div><div className="mut" style={{ fontSize: 12 }}>Agentics ทำงานร่วมกัน คุณเป็นคนควบคุม</div></div></div>
      <nav className="tabs" style={{ alignSelf: 'stretch' }}><a href="#" aria-current={mode === 'in' ? 'page' : undefined} onClick={(e) => { e.preventDefault(); setMode('in'); setErr(''); }} style={{ flex: 1, textAlign: 'center' }}>เข้าสู่ระบบ</a><a href="#" aria-current={mode === 'up' ? 'page' : undefined} onClick={(e) => { e.preventDefault(); setMode('up'); setErr(''); }} style={{ flex: 1, textAlign: 'center' }}>สมัครใหม่</a></nav>
      {mode === 'up' && <label>ชื่อที่ทีมเห็น<input className="inp" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} /></label>}
      <label>อีเมล<input className="inp" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
      <label>รหัสผ่าน<input className="inp" type="password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></label>
      {err && <span role="alert" className="err">{err}</span>}
      <button className="btn" disabled={busy} style={{ minHeight: 46 }}>{busy ? 'กำลังส่ง…' : mode === 'in' ? 'เข้าสู่ระบบ' : 'สมัครและเริ่มใช้ฟรี 100 credits'}</button>
      <p className="mut" style={{ margin: 0, fontSize: 12 }}>รหัสผ่านถูกเข้ารหัสก่อนเก็บ · ข้อมูลแต่ละ Workspace แยกกัน</p>
    </form>
  </main>);
}
