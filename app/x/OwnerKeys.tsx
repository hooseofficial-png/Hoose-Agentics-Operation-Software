'use client';
// เห็นเฉพาะเจ้าของ: passkey ที่ใช้ยืนยันคำสั่งเจ้าของ · หน้านี้ไม่มีช่องให้พิมพ์รหัสลับ และห้ามเพิ่ม
import { useCallback, useEffect, useState } from 'react';
import { toast } from './fx';
import { addKey, ownerCall } from './ownerkey';
type K = { id: string; name: string; print: string; state: 'on' | 'wait' | 'old'; usedAt: string | null; sign: string | null };
type Data = { locked: boolean; root?: string; host: string; keys: K[]; log: { act: string; at: string; name: string | null }[] };
const F = "Inter,'Noto Sans Thai',system-ui,sans-serif", LINE = '1px solid #E1E1E6', GREY = '#5E6068';
const btn: React.CSSProperties = { minHeight: 40, padding: '0 14px', borderRadius: 999, border: 0, background: '#18181B', color: '#fff', font: `500 13px ${F}`, cursor: 'pointer' }, light = { ...btn, background: '#fff', color: '#18181B', border: LINE };
const card: React.CSSProperties = { border: '1px solid #ECECF0', borderRadius: 20, background: '#fff', boxShadow: '0 1px 2px rgba(16,16,24,.04)', padding: 24, display: 'flex', flexDirection: 'column', gap: 16 };
const inp: React.CSSProperties = { display: 'block', width: '100%', minHeight: 40, marginTop: 4, padding: '8px 12px', border: LINE, borderRadius: 12, font: `16px ${F}`, boxSizing: 'border-box' };
const ACT: Record<string, string> = { 'POST /api/admin/ai': 'เปลี่ยนการเปิดปิด AI หรือเพดานงบ', 'PATCH /api/admin/access': 'เปิดหรือปิดเว็บ', 'POST /api/admin/access': 'เชิญคนเข้าเว็บ', 'DELETE /api/admin/access': 'เอาคนออกจากเว็บ', 'POST /api/admin/signup': 'เปลี่ยนการรับสมัคร', 'key.add': 'เพิ่ม passkey', 'key.revoke': 'ถอน passkey' };
const when = (t: string) => new Date(t).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' });
const api = (b?: unknown) => ownerCall('/api/owner/keys', b ? 'POST' : 'GET', b);

// ใบที่ต้องเอาไปเซ็นด้วยกุญแจแม่ในเครื่องที่ไม่ต่อเน็ต แล้วนำลายเซ็นกลับมาวาง
function Sign({ text, label, busy, onSig }: { text: string; label: string; busy: boolean; onSig: (s: string) => void }) {
  const [sig, setSig] = useState('');
  return <form onSubmit={(e) => { e.preventDefault(); onSig(sig); }} style={{ flexBasis: '100%', display: 'flex', flexDirection: 'column', gap: 10, padding: 16, borderRadius: 14, background: '#FAFAFB' }}>
    <span>คัดลอกใบนี้ไปเซ็นด้วยโปรแกรมกุญแจแม่ แล้วนำลายเซ็นกลับมาวาง ใบใช้ได้ 24 ชั่วโมง</span>
    <pre aria-label="ใบขอ" style={{ margin: 0, padding: 12, border: LINE, borderRadius: 12, background: '#fff', font: '12px/1.6 ui-monospace,Menlo,monospace', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{text}</pre>
    <button type="button" style={{ ...light, alignSelf: 'flex-start' }} onClick={() => navigator.clipboard.writeText(text).then(() => toast('คัดลอกใบแล้ว'), () => toast('คัดลอกไม่ได้ เลือกข้อความแล้วคัดลอกเอง', 'bad'))}>คัดลอกใบ</button>
    <label>ลายเซ็นจากกุญแจแม่ ห้ามวางรหัสลับในช่องนี้<input value={sig} onChange={(e) => setSig(e.target.value)} autoComplete="off" spellCheck={false} style={{ ...inp, fontFamily: 'ui-monospace,Menlo,monospace' }} /></label>
    <button style={{ ...btn, alignSelf: 'flex-start' }} disabled={busy || !sig.trim()}>{label}</button>
  </form>;
}

export function OwnerKeys() {
  const [d, setD] = useState<Data | null>(null), [err, setErr] = useState(''), [name, setName] = useState(''), [busy, setBusy] = useState(false), [off, setOff] = useState<{ id: string; text: string } | null>(null);
  const load = useCallback(async () => { const r = await api(); setErr(r.ok || r.status === 403 ? '' : r.b.say ?? 'โหลดข้อมูลกุญแจไม่สำเร็จ'); if (r.ok) setD(r.b); }, []);
  useEffect(() => { load(); }, [load]);
  const act = async (b: unknown, ok: string) => { setBusy(true); const r = await api(b); setBusy(false); if (!r.ok) { toast(r.b.say ?? 'ทำไม่สำเร็จ ลองใหม่', 'bad'); return; } setD(r.b); setOff(null); toast(ok); };
  const add = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); const r = await addKey(name.trim()); setBusy(false); if (!r.ok) return toast(r.b.say ?? 'เพิ่ม passkey ไม่สำเร็จ', 'bad'); setName(''); toast('สร้าง passkey แล้ว เหลือให้กุญแจแม่เซ็น'); load(); };
  const askOff = async (k: K) => { setBusy(true); const r = await api({ do: 'revoke', key: k.id }); setBusy(false); if (!r.ok) return toast(r.b.say ?? 'ขอใบถอนไม่สำเร็จ', 'bad'); setOff({ id: k.id, text: r.b.sign }); };
  if (err) return <section aria-label="กุญแจเจ้าของ" style={card}><span role="alert">{err} <button style={btn} onClick={load}>ลองใหม่</button></span></section>;
  if (!d) return null; const on = d.keys.filter((k) => k.state === 'on').length;
  return <section aria-label="กุญแจเจ้าของ" style={card}>
    <div><h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>กุญแจเจ้าของ</h2>
      <p style={{ margin: '4px 0 0', color: GREY }}>{!d.locked ? 'ยังไม่ได้ล็อก ตอนนี้ใครเข้าอีเมลเจ้าของได้ก็สั่งแทนได้ เริ่มโดยสร้างกุญแจแม่ แล้วใส่กุญแจสาธารณะเป็น OWNER_ROOT_KEY ใน Vercel' : on ? 'คำสั่งเจ้าของทุกคำสั่งต้องยืนยันด้วย passkey' : 'ล็อกแล้วแต่ยังไม่มี passkey ที่ใช้ได้ คำสั่งเจ้าของจึงใช้ไม่ได้จนกว่าจะเพิ่ม'}</p>
      {d.locked && <p style={{ margin: '4px 0 0', color: GREY }}>กุญแจแม่ <code>{d.root}</code> ใช้กับ {d.host}</p>}</div>
    {d.locked && <>
      {on === 1 && <p role="status" style={{ margin: 0, padding: 12, borderRadius: 12, background: '#FFF4E0', color: '#8A5300' }}>มี passkey ดอกเดียว เพิ่มดอกสำรองในอุปกรณ์อีกเครื่อง เผื่อเครื่องนี้หาย</p>}
      {d.keys.length > 0 && <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{d.keys.map((k) => <li key={k.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 12px', padding: '10px 0', borderTop: '1px solid #F0F0F3' }}>
        <span style={{ flex: '1 1 200px', minWidth: 0 }}><span style={{ display: 'block', fontWeight: 500, overflowWrap: 'anywhere' }}>{k.name}</span><span style={{ fontSize: 12, color: GREY }}><code>{k.print}</code>{k.usedAt ? ' ใช้ล่าสุด ' + when(k.usedAt) : ''}</span></span>
        <span style={{ color: k.state === 'on' ? '#1B7F51' : '#8A5300' }}>{k.state === 'on' ? 'ใช้ได้' : k.state === 'wait' ? 'รอกุญแจแม่เซ็น' : 'ใช้ไม่ได้ ต้องเพิ่มใหม่'}</span>
        {k.state !== 'wait' && <button style={light} disabled={busy} aria-label={'ถอน ' + k.name} onClick={() => askOff(k)}>ถอน</button>}
        {k.sign && <Sign text={k.sign} label="เปิดใช้ passkey" busy={busy} onSig={(sig) => act({ do: 'activate', key: k.id, sig }, 'เปิดใช้ passkey แล้ว')} />}
        {off?.id === k.id && <Sign text={off.text} label="ถอน passkey" busy={busy} onSig={(sig) => act({ do: 'revoke', key: k.id, sig }, 'ถอน passkey แล้ว')} />}
      </li>)}</ul>}
      <form onSubmit={add} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end' }}>
        <label style={{ flex: '1 1 220px' }}>ชื่ออุปกรณ์<input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="เช่น มือถือของฉัน" style={inp} /></label>
        <button style={btn} disabled={busy || !name.trim()}>เพิ่ม passkey</button></form>
      {d.log.length > 0 && <details><summary style={{ cursor: 'pointer', fontWeight: 600 }}>การใช้กุญแจล่าสุด</summary><ul style={{ listStyle: 'none', margin: '6px 0 0', padding: 0 }}>{d.log.map((l, i) => <li key={i} style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 12px', padding: '6px 0', borderTop: '1px solid #F0F0F3' }}><span style={{ flex: '1 1 200px' }}>{ACT[l.act] ?? l.act}</span><span style={{ color: GREY }}>{l.name ?? ''} {when(l.at)}</span></li>)}</ul></details>}
    </>}
  </section>;
}
