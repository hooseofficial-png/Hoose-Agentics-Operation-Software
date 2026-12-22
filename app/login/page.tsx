'use client';
import '../globals.css';
import { useEffect, useState } from 'react';
import { Logo } from '../components/Logo';
export default function Login() {
  const [mode, setMode] = useState<'in' | 'up'>('in'), [email, setEmail] = useState(''), [name, setName] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [google, setGoogle] = useState('/api/auth/google');
  useEffect(() => { if (new URLSearchParams(location.search).get('next') === '/quasar') setGoogle('/api/auth/google?next=quasar'); const e = new URLSearchParams(location.search).get('err'); const M: Record<string, string> = { google_off: 'เข้าด้วย Google ยังไม่เปิดใช้', google_cancel: 'ยกเลิกการเข้าด้วย Google', google_email: 'บัญชี Google นี้ยังไม่ยืนยันอีเมล', google_state: 'คำขอหมดอายุ ลองกดใหม่อีกครั้ง' }; if (e) setErr(M[e] ?? 'เข้าด้วย Google ไม่สำเร็จ ลองใหม่'); if (new URLSearchParams(location.search).get('msg') === 'guard') setErr('เข้าสู่ระบบอีกครั้งเพื่อยืนยันตัวตน แล้วระบบจะรีเซ็ต Passcode ยามให้'); }, []);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const r = await fetch('/api/auth/' + (mode === 'in' ? 'login' : 'signup'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, name, password: pw }) }).catch(() => null);
    setBusy(false); if (r?.ok) { location.href = new URLSearchParams(location.search).get('next') === '/quasar' ? '/quasar' : '/'; return; } setErr((await r?.json().catch(() => null))?.error ?? 'ต่อระบบไม่ได้ ลองใหม่');
  };
  return (<main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
    <form onSubmit={go} className="card" style={{ width: '100%', maxWidth: 400, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Logo size={36} /><div><div style={{ fontWeight: 600, fontSize: 17 }}>HOOSE Ecosystem</div><div className="mut" style={{ fontSize: 12 }}>Agentics ทำงานร่วมกัน คุณเป็นคนควบคุม</div></div></div>
      <a href={google} style={{ minHeight: 46, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, border: '1px solid #DADCE0', borderRadius: 999, background: '#fff', color: '#18181B', fontWeight: 500, textDecoration: 'none' }}><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>เข้าสู่ระบบด้วย Google</a>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#8A8D96', fontSize: 12 }}><span style={{ flex: 1, height: 1, background: '#ECECF0' }} />หรือใช้อีเมล<span style={{ flex: 1, height: 1, background: '#ECECF0' }} /></div>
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
