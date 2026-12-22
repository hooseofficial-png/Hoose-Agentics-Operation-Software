'use client';
// หน้าแอปจริงที่ใช้หน้าตาและการทำงานเดียวกับต้นแบบ · ข้อมูลเก็บที่ server ของบัญชีนี้ ไม่ใช่แค่ในเบราว์เซอร์
import { useEffect, useState } from 'react';
import { prepare, component, setOwner } from './runtime';
import { bootSync } from './sync';
import { installReal } from './real';
export function Proto({ name, user }: { name: string; user: { id: string; owner: boolean } }) {
  const [ready, setReady] = useState(false), [err, setErr] = useState('');
  useEffect(() => { let live = true; (setOwner(user.owner), installReal(), bootSync(user.id)).then(() => prepare(name)).then(() => live && setReady(true), (e) => live && setErr(String(e))); return () => { live = false; }; }, [name, user.id, user.owner]);
  if (err) return <p style={{ padding: 24, font: '14px Inter, sans-serif' }}>เปิดหน้านี้ไม่ได้: {err}</p>;
  if (!ready) return <div aria-busy="true" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F6F6F8', color: '#5E6068', font: '14px Inter, sans-serif' }}>กำลังเปิด…</div>;
  const C = component(name); return C ? <C /> : <p>ไม่พบหน้า {name}</p>;
}
