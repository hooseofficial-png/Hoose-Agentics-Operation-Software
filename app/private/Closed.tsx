'use client';
import '../auth.css';
import './private.css';
import { useState } from 'react';
import { Mark } from '../components/Quark';
import { post } from '../components/AuthCard';
import { Door } from './Door';

// closed = คนทั่วไปเปิดเว็บ · no = ลองเข้าแล้วแต่อีเมลไม่อยู่ในรายชื่อ · verify = ได้รับเชิญแล้ว เหลือยืนยันอีเมล
export type View = 'closed' | 'no' | 'verify';
type Props = { view: View; email: string; google: boolean; mail: boolean; contact: string };

export function Closed({ view, email, google, mail, contact }: Props) {
  const [near, setNear] = useState(false);
  const reach = { onPointerEnter: () => setNear(true), onPointerLeave: () => setNear(false), onFocus: () => setNear(true), onBlur: () => setNear(false) };
  return (<main className="qk pv">
    <header className="qk-brand"><Mark size={22} />Quark</header>
    <div className="pv-mid">
      <Door view={view} near={near} />
      <div className="pv-text">
        {view === 'closed' && <><h1>ขออภัย ตอนนี้เปิดเฉพาะทีมงานภายใน</h1><p>Quark ยังไม่เปิดให้คนภายนอกใช้ เข้าได้เฉพาะอีเมลที่ได้รับเชิญ</p></>}
        {view === 'no' && <div role="alert"><h1>ขออภัย อีเมลนี้ยังไม่ได้รับเชิญ</h1><p>ตอนนี้เปิดเฉพาะทีมงานภายใน<br />ถ้าคุณอยู่ในทีม แจ้งผู้ดูแลให้เพิ่มอีเมลนี้</p></div>}
        {view === 'verify' && <><h1>ยืนยันอีเมลก่อนเข้าใช้</h1><p>คุณได้รับเชิญแล้ว เหลือยืนยันว่า <b>{email}</b> เป็นอีเมลของคุณ</p></>}
      </div>
      <div className="pv-in" {...reach}>
        {view === 'verify' && mail && <Resend />}
        {google && <a className={view === 'verify' && mail ? 'pv-second' : 'qk-main'} href="/api/auth/google">{view === 'verify' ? 'ยืนยันด้วย Google' : view === 'no' ? 'ใช้บัญชี Google อื่น' : 'เข้าด้วย Google'}</a>}
        {view === 'verify' ? <a className="pv-second" href="/logout">ใช้อีเมลอื่น</a> : <a className="pv-second" href="/login">{view === 'no' ? 'ใช้อีเมลอื่น' : 'เข้าด้วยอีเมล'}</a>}
      </div>
    </div>
    <footer className="qk-fine">{contact && <a href={'mailto:' + contact}>ติดต่อผู้ดูแล</a>}<a href="/terms">Terms of Service</a><a href="/privacy">ความเป็นส่วนตัว</a></footer>
  </main>);
}

function Resend() {
  const [st, setSt] = useState<'idle' | 'busy' | 'sent'>('idle'), [err, setErr] = useState('');
  const send = async () => {
    setErr(''); setSt('busy'); const r = await post('/api/auth/verify/send', {});
    if (r.b.error === 'done') { location.href = '/'; return; }
    setSt(r.ok ? 'sent' : 'idle'); if (!r.ok) setErr(r.b.say);
  };
  return (<><button className="qk-main" disabled={st !== 'idle'} onClick={send}>{st === 'busy' ? 'กำลังส่ง…' : st === 'sent' ? 'ส่งแล้ว เช็กกล่องจดหมายและ Spam' : 'ส่งลิงก์ยืนยัน'}</button>{err && <span role="alert" className="err pv-err">{err}</span>}</>);
}
