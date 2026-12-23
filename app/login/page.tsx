'use client';
import '../globals.css';
import { useEffect, useState } from 'react';
import { AuthCard, post } from '../components/AuthCard';
type Mode = 'in' | 'up' | 'forgot';
const ERR: Record<string, string> = { google_off: 'เข้าด้วย Google ยังไม่เปิดใช้', google_cancel: 'ยกเลิกการเข้าด้วย Google', google_email: 'บัญชี Google นี้ยังไม่ยืนยันอีเมล', google_state: 'คำขอหมดอายุ ลองกดใหม่อีกครั้ง', google_closed: 'ตอนนี้ปิดรับสมัครชั่วคราว', google_day_cap: 'วันนี้มีคนสมัครเต็มแล้ว ลองใหม่พรุ่งนี้' };
const MSG: Record<string, string> = { guard: 'เข้าสู่ระบบอีกครั้งเพื่อยืนยันตัวตน แล้วระบบจะรีเซ็ต Passcode ยามให้', reset: 'ตั้งรหัสใหม่แล้ว · เข้าสู่ระบบด้วยรหัสใหม่ได้เลย' };
export default function Login() {
  const [mode, setMode] = useState<Mode>('in'), [email, setEmail] = useState(''), [name, setName] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [ok, setOk] = useState(''), [busy, setBusy] = useState(false);
  const [can, setCan] = useState<{ signup: boolean; google: boolean; mail: boolean } | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(location.search), e = q.get('err'), m = q.get('msg'); if (e) setErr(ERR[e] ?? 'เข้าด้วย Google ไม่สำเร็จ ลองใหม่'); if (m && MSG[m]) setOk(MSG[m]);
    fetch('/api/auth/options', { cache: 'no-store' }).then((r) => r.ok ? r.json() : null).then(setCan, () => {});
  }, []);
  const go = (m: Mode) => { setMode(m); setErr(''); setOk(''); };
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setOk(''); setBusy(true);
    const r = mode === 'forgot' ? await post('/api/auth/forgot', { email }) : mode === 'in' ? await post('/api/auth/login', { email, password: pw }) : await post('/api/auth/signup', { email, name, password: pw });
    if (r.ok && mode !== 'forgot') { location.href = '/'; return; } setBusy(false); r.ok ? setOk(r.b.say) : setErr(r.b.say);
  };
  const closed = mode === 'up' && can?.signup === false, noMail = mode === 'forgot' && can?.mail === false;
  const link: React.CSSProperties = { all: 'unset', cursor: 'pointer', color: '#6E56CF', fontSize: 13 };
  // กดเพื่ออ่าน เปิดแท็บใหม่ ไม่แย่งความสนใจจากฟอร์ม
  const quiet = { color: 'inherit', textDecoration: 'underline', textUnderlineOffset: 3 }, legal = <><a href="/terms" target="_blank" style={quiet}>Terms of Service</a> · <a href="/privacy" target="_blank" style={quiet}>นโยบายความเป็นส่วนตัว</a></>;
  return (<div className="quark-login">
    <style>{`
      .quark-login main{background:radial-gradient(ellipse at 14% 10%,#ffe0ee,transparent 52%),radial-gradient(ellipse at 90% 95%,#ded9ff,transparent 55%),#faf9fc}
      .quark-login main .card{border:1px solid #fff;border-radius:28px;background:#ffffffef;padding:clamp(18px,5vw,34px);box-shadow:0 24px 80px #35224f18}
      .quark-login input.inp{min-height:46px;border-radius:12px;margin-top:4px}
      .quark-login button:focus-visible,.quark-login input:focus-visible{outline:3px solid #9461dd;outline-offset:3px}
      .quark-login form button[type=submit]{background:#211b2e;color:white;min-height:46px;border-radius:14px}
    `}</style>
    <AuthCard sub="Workspace">
      {mode !== 'forgot' && <header style={{padding:'8px 0 12px'}}>
        <h1 style={{fontSize:26,lineHeight:1.35,margin:0}}>{mode === 'in'?'กลับมาที่ออฟฟิศ':'สร้างเวิร์กสเปซ'}</h1>
        <p style={{margin:'5px 0 0',color:'#625b70',fontSize:14}}>จัดการทีม ติดตามงาน และคุยกับ Quark</p>
      </header>}
    {can?.google && mode !== 'forgot' && !closed && <>
      <a href="/api/auth/google" style={{ minHeight: 46, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, border: '1px solid #DADCE0', borderRadius: 999, background: '#fff', color: '#18181B', fontWeight: 500, textDecoration: 'none' }}><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>{mode === 'up' ? 'สมัครด้วย Google' : 'เข้าสู่ระบบด้วย Google'}</a>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#6F727A', fontSize: 12 }}><span style={{ flex: 1, height: 1, background: '#ECECF0' }} />หรือใช้อีเมล<span style={{ flex: 1, height: 1, background: '#ECECF0' }} /></div></>}
    {mode === 'forgot' ? <h1 style={{ fontSize: 17, margin: 0 }}>ลืมรหัสผ่าน</h1>
      : <nav className="tabs" aria-label="เข้าสู่ระบบหรือสมัคร">{([['in', 'เข้าสู่ระบบ'], ['up', 'สมัครใหม่']] as const).map(([m, t]) => <a key={m} href="#" aria-current={mode === m ? 'page' : undefined} onClick={(e) => { e.preventDefault(); go(m); }} style={{ flex: 1, textAlign: 'center' }}>{t}</a>)}</nav>}
    {closed ? <p role="status" style={{ margin: '4px 0' }}>ตอนนี้ปิดรับสมัครชั่วคราว · ถ้ามีบัญชีแล้ว เข้าสู่ระบบได้ตามปกติ</p>
      : noMail ? <p role="status" style={{ margin: '4px 0' }}>ระบบส่งอีเมลยังไม่เปิด จึงยังตั้งรหัสใหม่ไม่ได้{can?.google ? ' · ถ้าใช้ Gmail เข้าด้วย Google ได้เลย' : ''}</p>
        : <form onSubmit={send} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {mode === 'forgot' && <p className="mut" style={{ margin: 0 }}>ใส่อีเมลที่สมัครไว้ เราจะส่งลิงก์ตั้งรหัสใหม่ให้</p>}
          {mode === 'up' && <label>ชื่อที่ทีมเห็น<input className="inp" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} /></label>}
          <label>อีเมล<input className="inp" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
          {mode !== 'forgot' && <label>รหัสผ่าน<input className="inp" type="password" required minLength={8} maxLength={200} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></label>}
          {err && <span role="alert" className="err">{err}</span>}{ok && <span role="status" className="okc">{ok}</span>}
          <button className="btn" disabled={busy} style={{ minHeight: 46 }}>{busy ? 'กำลังส่ง…' : mode === 'in' ? 'เข้าสู่ระบบ' : mode === 'up' ? 'สมัคร' : 'ส่งลิงก์ให้ฉัน'}</button>
          {mode === 'up' && <p className="mut" style={{ margin: 0, fontSize: 12 }}>ยืนยันอีเมลแล้วรับ 100 credits ฟรี · สมัครแล้วถือว่ายอมรับ {legal}</p>}
        </form>}
    {mode === 'in' && <button type="button" style={link} onClick={() => go('forgot')}>ลืมรหัสผ่าน</button>}{mode === 'forgot' && <button type="button" style={link} onClick={() => go('in')}>กลับไปเข้าสู่ระบบ</button>}
    {mode !== 'up' && <p className="mut" style={{ margin: 0, fontSize: 12 }}>{legal}</p>}
  </AuthCard></div>);
}
