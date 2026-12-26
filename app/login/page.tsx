'use client';
import '../globals.css';
import { useEffect, useState } from 'react';
import { post } from '../components/AuthCard';
import { Shell } from '../components/Quark';
import { useSwap } from '../components/useSwap';

type Mode = 'in' | 'up' | 'forgot';
const ERR: Record<string, string> = { google_off: 'ยังไม่เปิดเข้าสู่ระบบด้วย Google', google_cancel: 'ยกเลิกการเข้าสู่ระบบด้วย Google', google_state: 'หมดเวลา ลองกดปุ่ม Google อีกครั้ง', google_email: 'บัญชี Google นี้ยังไม่ยืนยันอีเมล', google_closed: 'ตอนนี้ปิดรับสมัครชั่วคราว', google_day_cap: 'วันนี้มีคนสมัครเต็มแล้ว ลองใหม่พรุ่งนี้' };
const MSG: Record<string, string> = { guard: 'เข้าสู่ระบบอีกครั้งเพื่อรีเซ็ตรหัสยาม', reset: 'ตั้งรหัสผ่านใหม่แล้ว เข้าสู่ระบบด้วยรหัสใหม่' };
const HEAD: Record<Mode, [string, string]> = { in: ['เข้าสู่ระบบ', 'กลับไปทำงานต่อกับทีม Agents ของคุณ'], up: ['สมัครใช้ Quark', 'ยืนยันอีเมลแล้วรับ 100 credits ฟรี'], forgot: ['ลืมรหัสผ่าน', 'ใส่อีเมลที่สมัครไว้ เราจะส่งลิงก์ตั้งรหัสใหม่ให้'] };

export default function Login() {
  const swap = useSwap<Mode>('in'), mode = swap.at;
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [show, setShow] = useState(false), [err, setErr] = useState(''), [sent, setSent] = useState(false), [busy, setBusy] = useState(false), [out, setOut] = useState(false);
  const [opts, setOpts] = useState<{ signup: boolean; google: boolean; mail: boolean } | null>(null), [msg, setMsg] = useState('');
  useEffect(() => {
    const q = new URLSearchParams(location.search), e = q.get('err');
    fetch('/api/auth/options').then((r) => r.json()).then(setOpts, () => setOpts({ signup: true, google: false, mail: false }));
    if (e) setErr(ERR[e] ?? 'เข้าสู่ระบบด้วย Google ไม่สำเร็จ ลองใหม่');
    setMsg(MSG[q.get('msg') ?? ''] ?? '');
  }, []);
  useEffect(() => { const again = (e: PageTransitionEvent) => { if (e.persisted) { setOut(false); setBusy(false); } }; addEventListener('pageshow', again); return () => removeEventListener('pageshow', again); }, []);
  const to = (m: Mode, d: 'next' | 'back' = 'next') => { setErr(''); setMsg(''); setSent(false); setShow(false); swap.go(m, d); };
  const enter = () => { setOut(true); setTimeout(() => { location.href = '/'; }, 220); };
  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault(); setErr(''); setBusy(true);
    const r = await post(mode === 'in' ? '/api/auth/login' : mode === 'up' ? '/api/auth/signup' : '/api/auth/forgot', mode === 'forgot' ? { email } : { email, password: pw });
    if (r.ok && mode !== 'forgot') { enter(); return; }
    if (r.b.error === 'private') { location.href = '/private?no=1'; return; }
    setBusy(false); if (r.ok) setSent(true); else setErr(r.b.say);
  };
  const closed = mode === 'up' && opts?.signup === false, noMail = mode === 'forgot' && opts?.mail === false;
  return (<Shell out={out}>
    <form {...swap.form} onSubmit={submit}>
      <div><h1>{HEAD[mode][0]}</h1><p className="qk-sub">{HEAD[mode][1]}</p></div>
      {msg && <p role="status" className="qk-note">{msg}</p>}
      {closed ? <p role="status" className="qk-note">ตอนนี้ปิดรับสมัครชั่วคราว บัญชีที่มีอยู่ยังเข้าใช้ได้ตามปกติ</p>
        : noMail ? <p role="status" className="qk-note">ระบบส่งอีเมลยังไม่เปิด{opts?.google ? ' เข้าด้วย Google ได้ถ้าใช้อีเมลเดียวกัน' : ''}</p> : <>
          {mode !== 'forgot' && opts?.google && <><a className="qk-google" href="/api/auth/google"><svg width="17" height="17" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z" /><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-7.9-6.2a24 24 0 0 0 0 21.6l7.9-6.2z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.1 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z" /></svg>{mode === 'up' ? 'สมัครด้วย Google' : 'เข้าสู่ระบบด้วย Google'}</a><div className="qk-or">หรือใช้อีเมล</div></>}
          <label>อีเมล<input className="qk-i" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@company.com" autoFocus /></label>
          {mode !== 'forgot' && <label>รหัสผ่าน<span className="qk-pw"><input className="qk-i" type={show ? 'text' : 'password'} required minLength={8} maxLength={200} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} placeholder={mode === 'up' ? 'อย่างน้อย 8 ตัวอักษร' : ''} /><button type="button" onClick={() => setShow(!show)} aria-pressed={show}>{show ? 'ซ่อน' : 'แสดง'}</button></span></label>}
        </>}
      {mode === 'in' && <button type="button" className="qk-link" onClick={() => to('forgot')}>ลืมรหัสผ่าน</button>}
      {err && <span role="alert" className="err">{err}</span>}
      {sent && <p role="status" className="qk-note">ถ้าอีเมลนี้มีบัญชีอยู่ ลิงก์จะไปถึงในไม่กี่นาที ใช้ได้ 30 นาที</p>}
      {!closed && !noMail && <button className="qk-main qk-wide" disabled={busy}>{busy ? 'กำลังทำ…' : mode === 'in' ? 'เข้าสู่ระบบ' : mode === 'up' ? 'สมัคร' : 'ส่งลิงก์ให้ฉัน'}</button>}
      {mode === 'up' && !closed && <p className="qk-fine">สมัครแล้วถือว่ายอมรับ <a href="/terms" target="_blank">Terms of Service</a> และ <a href="/privacy" target="_blank">นโยบายความเป็นส่วนตัว</a></p>}
      {mode === 'in' && <p className="qk-swap">ยังไม่มีบัญชี <button type="button" className="qk-link" onClick={() => to('up')}>สมัครใช้ Quark</button></p>}
      {mode === 'up' && <p className="qk-swap">มีบัญชีแล้ว <button type="button" className="qk-link" onClick={() => to('in', 'back')}>เข้าสู่ระบบ</button></p>}
      {mode === 'forgot' && <p className="qk-swap"><button type="button" className="qk-link" onClick={() => to('in', 'back')}>กลับไปเข้าสู่ระบบ</button></p>}
      {mode === 'in' && <p className="qk-swap qk-fine"><a href="/terms" target="_blank">Terms of Service</a> · <a href="/privacy" target="_blank">ความเป็นส่วนตัว</a></p>}
    </form>
  </Shell>);
}
