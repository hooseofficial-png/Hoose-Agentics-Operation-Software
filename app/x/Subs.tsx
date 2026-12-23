'use client';
// กล่องค่าระบบรายเดือนบนหน้าภาพรวม · รายการมาจากที่เจ้าของบัญชีจดเอง เก็บที่ /api/subs
import { useEffect, useState, type FormEvent } from 'react';
const F = "Inter,'Noto Sans Thai',system-ui,sans-serif";
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const money = (n: number, c: string) => (c === 'USD' ? '$' : '฿') + n.toLocaleString('th-TH', { maximumFractionDigits: 2 });
const EMPTY = { id: '', name: '', amount: '', currency: 'THB', period: 'month', due_month: '1', url: '' };
const field = { boxSizing: 'border-box' as const, minHeight: 40, minWidth: 0, padding: '0 12px', border: '1px solid #ECECF0', borderRadius: 12, background: '#fff', font: `13px ${F}`, color: '#18181B' };
const link = { border: 0, background: 'none', padding: '6px 4px', font: `600 12px ${F}`, cursor: 'pointer', color: '#6E56CF', textDecoration: 'none' };
export function SubsBoard() {
  const [d, setD] = useState<any>(null), [err, setErr] = useState(''), [form, setForm] = useState<typeof EMPTY | null>(null), [busy, setBusy] = useState(false);
  const call = async (url: string, init?: RequestInit) => {
    setErr(''); setBusy(true);
    try { const r = await fetch(url, init), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.say ?? 'โหลดไม่สำเร็จ ลองใหม่อีกครั้ง'); setD(j); return true; }
    catch (e: any) { setErr(e.message || 'เชื่อมต่อไม่ได้'); return false; } finally { setBusy(false); }
  };
  useEffect(() => { call('/api/subs'); }, []);
  const save = async (e: FormEvent) => { e.preventDefault(); if (!form || busy) return; if (await call('/api/subs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...form, id: form.id || undefined }) })) setForm(null); };
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => f && { ...f, [k]: e.target.value });
  const totals = d ? Object.entries(d.total as Record<string, number>).filter(([, n]) => n > 0) : [];
  return (<section aria-label="ค่าระบบรายเดือน" style={{ padding: '20px 22px', borderRadius: 22, background: '#fff', boxShadow: '0 1px 3px rgba(16,16,24,.05)', display: 'flex', flexDirection: 'column', gap: 12, font: `13px/1.45 ${F}`, color: '#18181B' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <span style={{ flex: '1 1 auto', fontSize: 12, fontWeight: 600, color: '#8A8D96' }}>ค่าระบบที่ต้องจ่าย{d ? ' · ' + MONTHS[d.month - 1] : ''}</span>
      <button type="button" onClick={() => setForm(form ? null : { ...EMPTY, due_month: String(d?.month ?? 1) })} aria-expanded={!!form} style={{ ...link, color: '#18181B' }}>{form ? 'ปิด' : '+ เพิ่มรายการ'}</button>
    </div>
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, flexWrap: 'wrap' }}>
      {!d ? <span style={{ color: '#8A8D96' }}>{err ? '—' : 'กำลังโหลด…'}</span> : totals.length ? totals.map(([c, n]) => <span key={c} style={{ fontSize: 30, fontWeight: 600, letterSpacing: -1, fontVariantNumeric: 'tabular-nums' }}>{money(n, c)}</span>) : <span style={{ color: '#5E6068' }}>{d.items.length ? 'เดือนนี้ไม่มียอดต้องจ่าย' : 'ยังไม่มีรายการ · เพิ่มค่าระบบที่คุณจ่ายอยู่ แล้วยอดรวมของเดือนจะขึ้นที่นี่'}</span>}
    </div>
    {err && <div role="alert" style={{ color: '#D93036' }}>{err} <button type="button" onClick={() => call('/api/subs')} style={link}>ลองใหม่</button></div>}
    {form && <form onSubmit={save} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 8, padding: 12, borderRadius: 14, background: '#FAFAFB' }}>
      <input aria-label="ชื่อระบบ" placeholder="ชื่อระบบ" required maxLength={80} value={form.name} onChange={set('name')} style={field} />
      <input aria-label="ยอดเงิน" placeholder="ยอดเงิน" required type="number" min="0.01" step="0.01" value={form.amount} onChange={set('amount')} style={field} />
      <select aria-label="สกุลเงิน" value={form.currency} onChange={set('currency')} style={field}><option value="THB">บาท</option><option value="USD">ดอลลาร์</option></select>
      <select aria-label="รอบจ่าย" value={form.period} onChange={set('period')} style={field}><option value="month">ทุกเดือน</option><option value="year">ทุกปี</option></select>
      {form.period === 'year' && <select aria-label="เดือนที่เรียกเก็บ" value={form.due_month} onChange={set('due_month')} style={field}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>}
      <input aria-label="ลิงก์หน้าบิล" placeholder="https:// หน้าบิล (ไม่ใส่ก็ได้)" type="url" maxLength={300} value={form.url} onChange={set('url')} style={field} />
      <button type="submit" disabled={busy} style={{ ...field, border: 0, background: '#18181B', color: '#fff', fontWeight: 600, cursor: 'pointer' }}>{busy ? 'กำลังบันทึก…' : form.id ? 'บันทึก' : 'เพิ่ม'}</button>
    </form>}
    {d?.items.map((x: any) => <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', borderTop: '1px solid #F2F2F5', paddingTop: 8, opacity: x.due ? 1 : .55 }}>
      <span style={{ flex: '1 1 140px', minWidth: 0, fontWeight: 500, overflowWrap: 'anywhere' }}>{x.name}<span style={{ marginLeft: 8, fontSize: 12, color: '#8A8D96', fontWeight: 400 }}>{x.period === 'month' ? 'ทุกเดือน' : 'ทุกปี · ' + MONTHS[x.due_month - 1]}</span></span>
      <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{money(x.amount, x.currency)}</span>
      {x.url && <a href={x.url} target="_blank" rel="noopener noreferrer" aria-label={'เปิดหน้าบิลของ ' + x.name} style={link}>เปิด ↗</a>}
      <button type="button" aria-label={'แก้ ' + x.name} onClick={() => setForm({ id: x.id, name: x.name, amount: String(x.amount), currency: x.currency, period: x.period, due_month: String(x.due_month ?? 1), url: x.url })} style={{ ...link, color: '#5E6068' }}>แก้</button>
      <button type="button" aria-label={'ลบ ' + x.name} disabled={busy} onClick={() => { if (confirm('ลบ “' + x.name + '” ออกจากรายการค่าระบบ?')) call('/api/subs?id=' + x.id, { method: 'DELETE' }); }} style={{ ...link, color: '#D93036' }}>ลบ</button>
    </div>)}
  </section>);
}
