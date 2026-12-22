'use client';
// หน้าแอปจริงที่ใช้หน้าตาและการทำงานเดียวกับต้นแบบ · ข้อมูลเก็บที่ server ของบัญชีนี้ ไม่ใช่แค่ในเบราว์เซอร์
import { useEffect, useState } from 'react';
import { prepare, component, setOwner } from './runtime';
import { bootSync } from './sync';
import { installReal } from './real';
import { celebrate } from './fx';
import { Connect } from './Connect';
// งานเสร็จ (ของใหม่เข้า Library หรือ AI เขียนเสร็จ) → ฉลองเล็กๆ
function watch() {
  const st = (window as any).__hooseEco4; if (!st || (window as any).__ecoWatch) return; (window as any).__ecoWatch = true;
  let cur = st.cur(), n = st.get().assets.length, done = new Set(st.get().assets.filter((a: any) => a.ai === 'done').map((a: any) => a.id));
  st.on(() => { const v = st.get(), c = st.cur(); if (c !== cur) { cur = c; n = v.assets.length; return; } const fin = v.assets.filter((a: any) => a.ai === 'done' && !done.has(a.id)); if (v.assets.length > n || fin.length) celebrate(); fin.forEach((a: any) => done.add(a.id)); n = v.assets.length; });
}
export function Proto({ name, user }: { name: string; user: { id: string; owner: boolean } }) {
  const [ready, setReady] = useState(false), [err, setErr] = useState('');
  const own = name === 'Connect';
  useEffect(() => { let live = true; (setOwner(user.owner), installReal(), bootSync(user.id)).then(() => own ? Promise.all([prepare('Top'), prepare('Copilot')]).then(() => undefined) : prepare(name)).then(() => { watch(); if (live) setReady(true); }, (e) => live && setErr(String(e))); return () => { live = false; }; }, [name, user.id, user.owner, own]);
  if (err) return <p style={{ padding: 24, font: '14px Inter, sans-serif' }}>เปิดหน้านี้ไม่ได้: {err}</p>;
  if (!ready) return <div aria-busy="true" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F6F6F8', color: '#5E6068', font: '14px Inter, sans-serif' }}>กำลังเปิด…</div>;
  if (own) { const T = component('Top'), Co = component('Copilot'); return <div style={{ minHeight: '100vh', background: '#F6F6F8' }}>{T && <T page="Connect" width="1280" />}<Connect />{Co && <Co page="Connect" />}</div>; }
  const C = component(name); return C ? <C /> : <p>ไม่พบหน้า {name}</p>;
}
