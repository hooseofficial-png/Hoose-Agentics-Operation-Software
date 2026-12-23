'use client';
// ยืนยันอีเมลจากลิงก์ · ต้องกดปุ่ม เพราะระบบสแกนลิงก์ของอีเมลบางเจ้าเปิดหน้าแทนคนได้
import '../globals.css';
import { useEffect, useState } from 'react';
import { AuthCard, post } from '../components/AuthCard';
import { useLinkToken } from '../components/linkToken';
export default function Verify() {
  const token = useLinkToken(), [err, setErr] = useState(''), [done, setDone] = useState<number | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { setErr(''); setDone(null); }, [token]); // เปิดลิงก์ใหม่ในแท็บเดิม
  const go = async () => { setErr(''); setBusy(true); const r = await post('/api/auth/verify', { token }); setBusy(false); r.ok ? setDone(r.b.credits) : setErr(r.b.say); };
  return (<AuthCard sub="ยืนยันอีเมล">
    {token === null ? <p className="mut">กำลังเปิด…</p> : done !== null ? <><p role="status" className="okc" style={{ margin: 0 }}>ยืนยันอีเมลแล้ว{done ? ' · ได้รับ ' + done + ' credits' : ''}</p><a className="btn" href="/" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 46 }}>เข้าใช้ QUARK</a></>
      : !token ? <p>ลิงก์นี้ไม่ครบ เปิดจากปุ่มในอีเมลอีกครั้ง</p> : <><p style={{ margin: 0 }}>กดปุ่มเพื่อยืนยันว่าอีเมลนี้เป็นของคุณ</p>{err && <span role="alert" className="err">{err}</span>}<button className="btn" disabled={busy} onClick={go} style={{ minHeight: 46 }}>{busy ? 'กำลังยืนยัน…' : 'ยืนยันอีเมล'}</button>{err && <a href="/">เปิด QUARK เพื่อขอลิงก์ใหม่</a>}</>}
  </AuthCard>);
}
