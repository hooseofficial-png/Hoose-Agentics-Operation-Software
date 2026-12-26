'use client';
// เห็นเฉพาะเจ้าของ: เปิดหรือปิดรับสมัคร ดูคนที่เพิ่งสมัคร และชื่อกับอีเมลติดต่อในหน้าข้อตกลง
import { useCallback, useEffect, useState } from 'react';
import { toast } from './fx';
import { ownerCall } from './ownerkey';
const F = "Inter,'Noto Sans Thai',system-ui,sans-serif", inp: React.CSSProperties = { display: 'block', width: '100%', minHeight: 40, marginTop: 4, padding: '0 12px', border: '1px solid #E1E1E6', borderRadius: 12, font: `16px ${F}`, boxSizing: 'border-box' }, btn: React.CSSProperties = { minHeight: 36, padding: '0 14px', borderRadius: 999, border: 0, background: '#18181B', color: '#fff', font: `500 13px ${F}`, cursor: 'pointer' };
const PLAN: Record<string, string> = { free: 'เริ่มต้น', plus: 'Plus', ent: 'Enterprise', owner: 'Unlock Premium' };
export function Signups() {
  const [d, setD] = useState<any>(null), [err, setErr] = useState(false), [cap, setCap] = useState(''), [name, setName] = useState(''), [contact, setContact] = useState(''), [busy, setBusy] = useState(false);
  const load = useCallback(async (fill = false) => { const r = await fetch('/api/admin/signup', { cache: 'no-store' }).catch(() => null); if (!r?.ok) { setErr(r?.status !== 403); return; } const j = await r.json(); setErr(false); setD(j); if (fill) { setCap(String(j.settings.signup_day_cap)); setName(j.settings.legal_name); setContact(j.settings.contact_email); } }, []);
  useEffect(() => { load(true); }, [load]);
  const save = async (b: any, ok: string) => { setBusy(true); const r = await ownerCall('/api/admin/signup', 'POST', b); setBusy(false); if (!r.ok) { toast(r.b.say ?? 'บันทึกไม่สำเร็จ', 'bad'); return; } toast(ok); load(); };
  if (err) return <section style={{ border: '1px solid #ECECF0', borderRadius: 20, background: '#fff', padding: 24 }}>โหลดข้อมูลการสมัครไม่ได้ <button style={btn} onClick={() => load(true)}>ลองใหม่</button></section>;
  if (!d) return null; const s = d.settings, dot = (on: boolean, t: string, off: string) => <span style={{ fontSize: 12, padding: '3px 10px', borderRadius: 999, background: on ? '#E9F7F0' : '#FFF4E0', color: on ? '#1B7F51' : '#8A5300', fontWeight: 500 }}>{on ? t : off}</span>;
  return <section aria-label="การสมัคร" style={{ border: '1px solid #ECECF0', borderRadius: 20, background: '#fff', boxShadow: '0 1px 2px rgba(16,16,24,.04)', padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}><div style={{ flex: '1 1 260px' }}><h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>การสมัคร</h2><p style={{ margin: '4px 0 0', color: '#5E6068' }}>ทั้งหมด {d.counts.all} บัญชี · วันนี้ {d.counts.today} · ยืนยันอีเมลแล้ว {d.counts.verified} · เห็นเฉพาะเจ้าของระบบ</p></div>
      {dot(s.signup_open, 'เปิดรับสมัคร', 'ปิดรับสมัคร')}<button style={s.signup_open ? { ...btn, background: '#fff', color: '#18181B', border: '1px solid #E1E1E6' } : btn} disabled={busy} onClick={() => save({ open: !s.signup_open }, s.signup_open ? 'ปิดรับสมัครแล้ว · คนเดิมเข้าได้ตามปกติ' : 'เปิดรับสมัครแล้ว')}>{s.signup_open ? 'ปิดรับสมัคร' : 'เปิดรับสมัคร'}</button></div>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{dot(d.mail, 'ส่งอีเมลได้', 'ยังส่งอีเมลไม่ได้ · ใส่ RESEND_API_KEY และ MAIL_FROM ใน Vercel')}{dot(d.google, 'Google Login ใช้ได้', 'Google Login ยังไม่เปิด · ใส่ OAUTH_GOOGLE_ID และ OAUTH_GOOGLE_SECRET ใน Vercel')}</div>
    <form onSubmit={(e) => { e.preventDefault(); save({ cap: Number(cap), name, contact }, 'บันทึกแล้ว'); }} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12, alignItems: 'end' }}>
      <label>รับสมัครสูงสุดต่อวัน<input style={inp} type="number" min={0} max={10000} required value={cap} onChange={(e) => setCap(e.target.value)} /></label>
      <label>ชื่อผู้ให้บริการในหน้าข้อตกลง<input style={inp} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="ชื่อบริษัทหรือชื่อบุคคล" /></label>
      <label>อีเมลติดต่อที่ลูกค้าเห็น<input style={inp} type="email" value={contact} onChange={(e) => setContact(e.target.value)} /></label>
      <button style={{ ...btn, minHeight: 40, justifySelf: 'start' }} disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึก'}</button></form>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}><caption style={{ textAlign: 'left', fontWeight: 600, paddingBottom: 6 }}>สมัครล่าสุด</caption><thead><tr>{['อีเมล', 'สมัครเมื่อ', 'อีเมลยืนยัน', 'แพ็กเกจ', 'Credits'].map((h, i) => <th key={h} scope="col" style={{ textAlign: i === 4 ? 'right' : 'left', padding: '6px 8px 6px 0', fontWeight: 500, color: '#5E6068', borderBottom: '1px solid #ECECF0' }}>{h}</th>)}</tr></thead>
      <tbody>{d.recent.map((u: any) => <tr key={u.email}>{[u.email, new Date(u.created_at).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' }), u.verified ? 'แล้ว' : 'ยัง', PLAN[u.plan] ?? u.plan, u.plan === 'owner' ? '–' : u.credits_left.toLocaleString('th-TH')].map((v, i) => <td key={i} style={{ textAlign: i === 4 ? 'right' : 'left', padding: '8px 8px 8px 0', borderBottom: '1px solid #F0F0F3', fontVariantNumeric: 'tabular-nums' }}>{v}</td>)}</tr>)}</tbody></table></div>
  </section>;
}
