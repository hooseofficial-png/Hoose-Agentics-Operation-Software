'use client';
import { useEffect, useMemo, useState } from 'react';
import { AGENTS, ACTIONS } from '@/lib/agents';
import { AgentFace } from '../components/Logo';
import { Result } from '../components/Result';
const rid = () => crypto.randomUUID().replace(/-/g, '');
export function Sandbox({ prices, canCreate }: { prices: Record<string, number>; canCreate: boolean }) {
  const [pool, setPool] = useState<string[]>(['cmo', 'coo']), [clients, setClients] = useState<{ id: string; name: string }[]>([]), [picked, setPicked] = useState<string[]>([]);
  const [action, setAction] = useState<string>('think'), [text, setText] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [out, setOut] = useState<any>(null), [saved, setSaved] = useState(''), [newClient, setNewClient] = useState(''), [left, setLeft] = useState<number | null>(null);
  useEffect(() => { fetch('/api/clients').then((r) => r.ok ? r.json() : []).then(setClients); }, []);
  const locked = (id: string) => !canCreate && (id === 'deliver' || id === 'agent');
  const flip = (k: string, list: string[], set: (x: string[]) => void) => set(list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);
  const onText = (v: string) => { const m = v.match(/^\/(\S*)$/); setText(v); if (m) { const hit = ACTIONS.find((a) => a.t.slice(1).startsWith(m[1]) && m[1]); if (hit && !locked(hit.id)) { setAction(hit.id); setText(''); } } };
  const run = async () => {
    setErr(''); setSaved(''); setBusy(true); setOut(null);
    const r = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, text, pool, clients: picked, requestId: rid() }) }).catch(() => null);
    const b = await r?.json().catch(() => null); setBusy(false);
    if (!r?.ok) { setErr(b?.say ?? 'ทำไม่สำเร็จ'); return; } setOut({ action, data: b.data }); if (b.creditsLeft != null) setLeft(b.creditsLeft);
  };
  const save = async () => { const r = await fetch('/api/outcomes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ work: out.data }) }); setSaved(r.ok ? 'เก็บใน Library แล้ว' : 'เก็บไม่สำเร็จ'); };
  const addClient = async () => { const n = newClient.trim(); if (!n) return; const r = await fetch('/api/clients', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: n }) }); if (r.ok) { const c = await r.json(); setClients((l) => [...l.filter((x) => x.id !== c.id), c]); setPicked((p) => [...p, c.id]); setNewClient(''); } };
  const cost = prices[action] ?? 0, act = useMemo(() => ACTIONS.find((a) => a.id === action), [action]);
  return (<>
    <h1>Sandbox</h1><p className="mut" style={{ margin: '0 0 20px' }}>เลือกของลง Pool แล้วสั่งงาน · พิมพ์ / เพื่อเปลี่ยนคำสั่ง</p>
    <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1fr)', gap: 16 }}>
      <section className="card" aria-label="Pool"><h2>Pool · Agents</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{AGENTS.map((a) => <button key={a.key} className="chip" aria-pressed={pool.includes(a.key)} onClick={() => flip(a.key, pool, setPool)} title={a.duty}><AgentFace color={a.color} size={20} />{a.name}</button>)}</div>
        <h2 style={{ marginTop: 16 }}>ลูกค้า</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>{clients.map((c) => <button key={c.id} className="chip" aria-pressed={picked.includes(c.id)} onClick={() => flip(c.id, picked, setPicked)}>{c.name}</button>)}
          <span style={{ display: 'flex', gap: 6 }}><input className="inp" style={{ minHeight: 36, width: 180 }} placeholder="เพิ่มลูกค้า" value={newClient} onChange={(e) => setNewClient(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) addClient(); }} /><button className="btn2" style={{ minHeight: 36 }} onClick={addClient}>เพิ่ม</button></span></div>
      </section>
      <section className="card" aria-label="สั่งงาน">
        <div role="group" aria-label="คำสั่ง" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>{ACTIONS.map((a) => <button key={a.id} className="chip" aria-pressed={action === a.id} disabled={locked(a.id)} onClick={() => setAction(a.id)} title={locked(a.id) ? 'ต้องเป็น Plus ขึ้นไป' : a.d}>{a.t} <span style={{ opacity: .7, fontSize: 12 }}>{prices[a.id]}</span></button>)}</div>
        <p className="mut" style={{ margin: '0 0 8px' }}>{act?.d}{!canCreate && ' · แพ็กเกจเริ่มต้นใช้ /ส่งมอบ และ /สร้าง Agent ไม่ได้'}</p>
        <textarea className="inp" aria-label="คำสั่ง" value={text} onChange={(e) => onText(e.target.value)} placeholder="เช่น ทำ Pitch Deck แคมเปญเปิดร้านกาแฟสาขาใหม่ ให้ลูกค้าที่เลือก" maxLength={8000} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10, flexWrap: 'wrap' }}><button className="btn" disabled={busy || !text.trim()} onClick={run}>{busy ? 'Agents กำลังทำงาน…' : `สั่งงาน · ${cost} credits`}</button>{left != null && <span className="mut">เหลือ {left} credits</span>}{err && <span role="alert" className="err">{err}</span>}</div>
        <p className="mut" style={{ fontSize: 12, margin: '8px 0 0' }}>เบอร์โทร อีเมล และเลขยาวถูกปิดบังก่อนส่งให้ Claude · ถ้าทำไม่สำเร็จ credits คืนอัตโนมัติ</p>
      </section>
      {out && <section className="card" aria-label="Delivered outcome"><h2>Delivered outcome</h2><Result action={out.action} data={out.data} />{out.action === 'deliver' && <div style={{ marginTop: 14, display: 'flex', gap: 10, alignItems: 'center' }}><button className="btn" onClick={save} disabled={!!saved}>เก็บลง Library</button>{saved && <span className="okc">{saved}</span>}</div>}</section>}
    </div>
  </>);
}
