'use client';
// ก่อนเข้าแอปครั้งแรก: สร้าง Workspace ของตัวเอง หรือเข้าร่วม Workspace ของทีมด้วย Party Code
import '../globals.css';
import { useState } from 'react';
import { Logo } from '../components/Logo';
import { celebrate } from '../x/fx';
import { wsName } from '@/lib/wsname';
const KINDS = ['บริษัท', 'ทีม', 'ส่วนตัว'];
export default function Start() {
  const [mode, setMode] = useState<'new' | 'join'>('new'), [name, setName] = useState(''), [kind, setKind] = useState('บริษัท'), [code, setCode] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const send = async (url: string, b: unknown) => { setErr(''); setBusy(true); const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).catch(() => null); const j = await r?.json().catch(() => ({})); if (r?.status === 401) { location.href = '/login'; return; } if (!r?.ok) { setBusy(false); setErr((j?.say ?? j?.error) ?? 'ต่อระบบไม่ได้ ลองใหม่'); return; } localStorage.removeItem('hoose-eco-v3'); localStorage.removeItem('eco-fresh'); celebrate(); setTimeout(() => { location.href = '/Main.dc.html'; }, 700); };
  const pick = (on: boolean): React.CSSProperties => ({ flex: 1, padding: '14px 16px', borderRadius: 16, border: `1.5px solid ${on ? '#6E56CF' : '#E1E1E6'}`, background: on ? '#F0EEFB' : '#fff', textAlign: 'left', cursor: 'pointer', font: 'inherit', color: '#18181B' });
  return (<main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
    <section className="card" style={{ width: '100%', maxWidth: 460, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Logo size={36} /><div><h1 style={{ margin: 0, fontWeight: 600, fontSize: 19 }}>เริ่มใช้ QUARK</h1><div className="mut" style={{ fontSize: 12 }}>เลือกว่าจะเริ่ม Workspace ใหม่ หรือเข้าร่วมทีม</div></div></div>
      <div role="radiogroup" aria-label="วิธีเริ่ม" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button role="radio" aria-checked={mode === 'new'} onClick={() => { setMode('new'); setErr(''); }} style={pick(mode === 'new')}><b style={{ display: 'block' }}>สร้าง Workspace</b><span className="mut" style={{ fontSize: 12 }}>เริ่มว่างๆ แล้วเปิด Agents ที่ต้องใช้</span></button>
        <button role="radio" aria-checked={mode === 'join'} onClick={() => { setMode('join'); setErr(''); }} style={pick(mode === 'join')}><b style={{ display: 'block' }}>เข้าร่วมด้วย Party Code</b><span className="mut" style={{ fontSize: 12 }}>ใส่รหัสที่เจ้าของ Workspace ส่งให้</span></button>
      </div>
      {mode === 'new' ? <form onSubmit={(e) => { e.preventDefault(); send('/api/start', { name, kind }); }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label>ชื่อ Workspace<input className="inp" required maxLength={50} value={name} onChange={(e) => setName(e.target.value)} placeholder="ชื่อคุณหรือชื่อทีม" autoFocus />{name.trim() && <span className="mut" style={{ fontSize: 12 }}>จะแสดงเป็น “{wsName(name)}”</span>}</label>
        <div role="radiogroup" aria-label="ประเภท" style={{ display: 'flex', gap: 8 }}>{KINDS.map((k) => <button type="button" key={k} role="radio" aria-checked={kind === k} onClick={() => setKind(k)} style={{ minHeight: 40, padding: '0 16px', borderRadius: 999, border: `1px solid ${kind === k ? '#18181B' : '#E1E1E6'}`, background: kind === k ? '#18181B' : '#fff', color: kind === k ? '#fff' : '#18181B', font: '500 13px inherit', cursor: 'pointer' }}>{k}</button>)}</div>
        {err && <span role="alert" className="err">{err}</span>}
        <button className="btn" disabled={busy} style={{ minHeight: 46 }}>{busy ? 'กำลังสร้าง…' : 'สร้างและเข้าใช้งาน'}</button>
      </form> : <form onSubmit={(e) => { e.preventDefault(); send('/api/party/join', { code }); }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label>Party Code<input className="inp" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))} placeholder="เช่น K7Q2M9" autoFocus style={{ letterSpacing: 4, fontFamily: 'ui-monospace,Menlo,monospace', fontSize: 20, textAlign: 'center' }} /></label>
        <p className="mut" style={{ margin: 0, fontSize: 12 }}>ขอรหัสจากเจ้าของ Workspace · เขากดปุ่ม “แชร์” มุมขวาบนแล้วคัดลอกรหัสส่งให้</p>
        {err && <span role="alert" className="err">{err}</span>}
        <button className="btn" disabled={busy || code.length < 6} style={{ minHeight: 46 }}>{busy ? 'กำลังเข้าร่วม…' : 'เข้าร่วม'}</button>
      </form>}
    </section>
  </main>);
}
