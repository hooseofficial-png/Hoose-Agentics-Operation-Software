'use client';
// เห็นเฉพาะเจ้าของ: ปิดเว็บให้เฉพาะคนที่ได้รับเชิญ และรายชื่ออีเมลที่เข้าได้
import { useCallback, useEffect, useState } from 'react';
import { toast } from './fx';

type Data = { closed: boolean; invites: { email: string; joined: boolean; verified: boolean }[]; waiting: { email: string }[] };
const F = "Inter,'Noto Sans Thai',system-ui,sans-serif", LINE = '1px solid #E1E1E6';
const btn: React.CSSProperties = { minHeight: 36, padding: '0 14px', borderRadius: 999, border: 0, background: '#18181B', color: '#fff', font: `500 13px ${F}`, cursor: 'pointer' }, light = { ...btn, background: '#fff', color: '#18181B', border: LINE };
const card: React.CSSProperties = { border: '1px solid #ECECF0', borderRadius: 20, background: '#fff', boxShadow: '0 1px 2px rgba(16,16,24,.04)', padding: 24, display: 'flex', flexDirection: 'column', gap: 16 };
const row: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px', padding: '8px 0', borderTop: '1px solid #F0F0F3' };
const list: React.CSSProperties = { listStyle: 'none', margin: '6px 0 0', padding: 0 }, h3: React.CSSProperties = { margin: 0, fontSize: 13, fontWeight: 600 };

export function Invites() {
  const [d, setD] = useState<Data | null>(null), [err, setErr] = useState(false), [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const call = useCallback(async (method: string, b?: unknown) => {
    const r = await fetch('/api/admin/access', { method, cache: 'no-store', ...(b ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) } : {}) }).catch(() => null);
    return { ok: !!r?.ok, status: r?.status, j: await r?.json().catch(() => null) };
  }, []);
  const load = useCallback(async () => { const r = await call('GET'); setErr(!r.ok && r.status !== 403); if (r.ok) setD(r.j); }, [call]);
  useEffect(() => { load(); }, [load]);
  const act = async (method: string, b: unknown, ok: string) => {
    setBusy(true); const r = await call(method, b); setBusy(false);
    if (!r.ok) { toast(r.j?.say ?? 'บันทึกไม่สำเร็จ ลองใหม่', 'bad'); return false; }
    setD(r.j); toast(ok); return true;
  };
  const add = async (e: React.FormEvent) => { e.preventDefault(); const emails = text.split(/[\s,;]+/).filter(Boolean); if (emails.length && await act('POST', { emails }, 'เพิ่มคนที่เข้าได้แล้ว')) setText(''); };

  if (err) return <section style={card}><span>โหลดรายชื่อคนที่เข้าได้ไม่สำเร็จ <button style={btn} onClick={load}>ลองใหม่</button></span></section>;
  if (!d) return null;
  return (<section aria-label="ใครเข้าเว็บได้" style={card}>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
      <div style={{ flex: '1 1 260px' }}><h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>ใครเข้าเว็บได้</h2>
        <p style={{ margin: '4px 0 0', color: '#5E6068' }}>{d.closed ? 'เปิดเฉพาะอีเมลที่ได้รับเชิญ คนอื่นเห็นหน้าเฉพาะทีมงานภายใน' : 'เปิดให้ทุกคน รายชื่อด้านล่างยังไม่มีผลจนกว่าจะปิดเว็บ'}</p></div>
      <button style={d.closed ? light : btn} disabled={busy} onClick={() => { if (!d.closed || confirm('เปิดให้คนภายนอกเข้าเว็บได้ใช่ไหม')) act('PATCH', { closed: !d.closed }, d.closed ? 'เปิดให้ทุกคนแล้ว' : 'ปิดเว็บแล้ว เข้าได้เฉพาะคนที่ได้รับเชิญ'); }}>{d.closed ? 'เปิดให้ทุกคน' : 'ปิดให้เฉพาะคนที่เชิญ'}</button>
    </div>
    <form onSubmit={add} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end' }}>
      <label style={{ flex: '1 1 260px' }}>เพิ่มอีเมล ใส่หลายอีเมลได้<input value={text} onChange={(e) => setText(e.target.value)} inputMode="email" autoComplete="off" placeholder="name@company.com" style={{ display: 'block', width: '100%', minHeight: 40, marginTop: 4, padding: '0 12px', border: LINE, borderRadius: 12, font: `16px ${F}`, boxSizing: 'border-box' }} /></label>
      <button style={{ ...btn, minHeight: 40 }} disabled={busy || !text.trim()}>เชิญ</button>
    </form>
    <div><h3 style={h3}>เข้าได้ {d.invites.length} อีเมล และเจ้าของระบบ</h3>
      {d.invites.length ? <ul style={list}>{d.invites.map((i) => <li key={i.email} style={row}><span style={{ flex: '1 1 200px', minWidth: 0, overflowWrap: 'anywhere' }}>{i.email}</span><span style={{ color: '#5E6068' }}>{i.verified ? 'พร้อมใช้' : i.joined ? 'รอยืนยันอีเมล' : 'ยังไม่สมัคร'}</span><button style={light} disabled={busy} aria-label={'เอา ' + i.email + ' ออก'} onClick={() => act('DELETE', { email: i.email }, 'เอาออกแล้ว')}>เอาออก</button></li>)}</ul>
        : <p style={{ margin: '6px 0 0', color: '#5E6068' }}>ยังไม่ได้เชิญใคร</p>}</div>
    {d.waiting.length > 0 && <div><h3 style={h3}>มีบัญชีแล้วแต่ยังไม่ได้รับเชิญ</h3>
      <ul style={list}>{d.waiting.map((w) => <li key={w.email} style={row}><span style={{ flex: '1 1 200px', minWidth: 0, overflowWrap: 'anywhere' }}>{w.email}</span><button style={light} disabled={busy} aria-label={'เชิญ ' + w.email} onClick={() => act('POST', { emails: [w.email] }, 'เชิญแล้ว')}>เชิญ</button></li>)}</ul></div>}
  </section>);
}
