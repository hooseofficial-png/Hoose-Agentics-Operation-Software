'use client';
// กล่องค่าระบบรายเดือนบนหน้าภาพรวม · ยอดมาจากใบเสร็จใน Gmail ที่เชื่อมไว้ (คนยืนยันแต่ละเจ้าก่อนนับ) · /api/subs
import { useEffect, useRef, useState } from 'react';
import { toast } from './fx';
const F = "Inter,'Noto Sans Thai',system-ui,sans-serif";
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const money = (n: number, c: string) => (c === 'USD' ? '$' : '฿') + n.toLocaleString('th-TH', { maximumFractionDigits: 2 });
const sums = (m: Record<string, number>) => Object.entries(m).filter(([, n]) => n > 0).map(([c, n]) => money(n, c)).join(' + ');
const day = (t: string) => new Date(t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' });
const pill = { minHeight: 32, padding: '0 12px', borderRadius: 999, border: '1px solid #E1E1E6', background: '#fff', color: '#18181B', font: `500 12px ${F}`, cursor: 'pointer' };
const link = { border: 0, background: 'none', padding: '6px 4px', font: `600 12px ${F}`, cursor: 'pointer', color: '#6E56CF', textDecoration: 'none' };
export function SubsBoard({ vis }: { vis?: string }) {
  const [full, setFull] = useState(false);
  const [d, setD] = useState<any>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [mail, setMail] = useState(false), [scan, setScan] = useState(''), alive = useRef(true);
  const call = async (url: string, init?: RequestInit) => {
    setErr(''); setBusy(true);
    try { const r = await fetch(url, init), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.say ?? 'โหลดไม่สำเร็จ ลองใหม่อีกครั้ง'); setD(j); return true; }
    catch (e: any) { setErr(e.message || 'เชื่อมต่อไม่ได้'); return false; } finally { setBusy(false); }
  };
  const check = async (boxes: any[]) => {
    setErr(''); const bad: string[] = [];
    for (const b of boxes) for (let i = 0, read = 0; i < 15 && alive.current; i++) {
      setScan('กำลังอ่านใบเสร็จจาก ' + b.name.replace('Gmail · ', '') + (read ? ' · อ่านแล้ว ' + read + ' ฉบับ' : '…'));
      const r = await fetch('/api/sources/' + b.id, { method: 'POST' }).catch(() => null), j = await r?.json().catch(() => ({}));
      if (!r?.ok) { bad.push(b.name + ': ' + (j?.say ?? j?.error ?? 'เชื่อมต่อไม่ได้')); break; }
      if (!j.left) break; read += 40;
    }
    if (!alive.current) return; setScan(''); await call('/api/subs'); if (bad.length) setErr(bad.join(' · '));
  };
  useEffect(() => {
    alive.current = true; const q = new URLSearchParams(location.search);
    if (q.get('ok') === 'gmail') toast('เชื่อม Gmail แล้ว'); if (q.get('err')) toast(q.get('err') === 'setup' ? 'Gmail ยังไม่ได้ตั้งค่า' : q.get('err')!, 'bad'); if (q.get('ok') || q.get('err')) history.replaceState(null, '', location.pathname);
    fetch('/api/oauth', { cache: 'no-store' }).then((r) => r.ok ? r.json() : null).then((j) => setMail(!!j?.apps?.gmail?.ready)).catch(() => {});
    // เปิดหน้าแล้วตรวจเองเมื่อข้อมูลเก่ากว่า 1 ชั่วโมง หรือเพิ่งเชื่อมและยังอ่านไม่ครบ
    fetch('/api/subs', { cache: 'no-store' }).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.say); setD(j); const old = j.boxes.filter((b: any) => b.status !== 'error' && (q.get('ok') === 'gmail' || !b.last_at || Date.now() - new Date(b.last_at).getTime() > 3600_000)); if (old.length) check(old); }).catch((e) => setErr(e.message || 'เชื่อมต่อไม่ได้'));
    return () => { alive.current = false; };
  }, []);
  // แบบตัวเลข: ยอดของเดือนอย่างเดียว กดแล้วเปิดรายการเต็ม
  if (vis === 'num' && !full) {
    const sum = Object.entries((d?.total ?? {}) as Record<string, number>).filter(([, n]) => n > 0), open = (d?.vendors ?? []).filter((v: any) => v.rule === null || v.rule === '').length, late = (d?.vendors ?? []).some((v: any) => v.state === 'failed');
    return (<button type="button" onClick={() => setFull(true)} aria-label="Subscription เดือนนี้ กดเพื่อดูรายการ" style={{ border: 0, background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 6, font: `13px/1.45 ${F}`, color: '#18181B' }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: '#6F727A' }}>Subscription</span>
      {(sum.length ? sum : [['', 0]]).map(([c, n]) => <span key={String(c)} style={{ fontSize: 30, fontWeight: 600, letterSpacing: -1, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums', color: late || err ? '#D93036' : '#18181B' }}>{c ? money(Number(n), String(c)) : '—'}</span>)}
      {open > 0 && <span style={{ alignSelf: 'flex-start', padding: '2px 9px', borderRadius: 999, background: '#F0EEFB', color: '#5B45B8', fontSize: 12, fontWeight: 600 }}>ยืนยัน {open}</span>}
    </button>);
  }
  const link2 = () => { location.href = '/api/oauth/gmail?ws=' + encodeURIComponent((window as any).__hooseEco4?.cur?.() ?? ''); };
  const rule = (key: string, r: string) => call('/api/subs/rule', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key, rule: r }) });
  const drop = async (b: any) => { if (!confirm('เลิกเชื่อม ' + b.name + '? ใบเสร็จที่อ่านจากกล่องนี้จะไม่ถูกนับอีก')) return; const r = await fetch('/api/sources/' + b.id, { method: 'DELETE' }).catch(() => null); if (r?.ok) call('/api/subs'); else setErr('เลิกเชื่อมไม่สำเร็จ ลองใหม่อีกครั้ง'); };
  const ask = (d?.vendors ?? []).filter((v: any) => !v.rule), on = (d?.vendors ?? []).filter((v: any) => v.rule === 'month' || v.rule === 'once'), no = (d?.vendors ?? []).filter((v: any) => v.rule === 'no'), row = { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' as const, borderTop: '1px solid #F2F2F5', paddingTop: 8 };
  const totals = d ? Object.entries(d.total as Record<string, number>).filter(([, n]) => n > 0) : [];
  return (<section aria-label="ค่าระบบรายเดือน" style={{ padding: '20px 22px', borderRadius: 22, background: '#fff', boxShadow: '0 1px 3px rgba(16,16,24,.05)', display: 'flex', flexDirection: 'column', gap: 12, font: `13px/1.45 ${F}`, color: '#18181B' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <span style={{ flex: '1 1 auto', fontSize: 12, fontWeight: 600, color: '#8A8D96' }}>ค่าระบบที่ต้องจ่าย{d ? ' · ' + MONTHS[d.month - 1] : ''}</span>
      {mail && <button type="button" onClick={link2} style={link}>{d?.boxes.length ? '+ อีก Gmail' : '+ เชื่อม Gmail'}</button>}
    </div>
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, flexWrap: 'wrap' }}>
      {!d ? <span style={{ color: '#8A8D96' }}>{err ? '—' : 'กำลังโหลด…'}</span> : totals.length ? totals.map(([c, n]) => <span key={c} style={{ fontSize: 30, fontWeight: 600, letterSpacing: -1, fontVariantNumeric: 'tabular-nums' }}>{money(n, c)}</span>) : <span style={{ color: '#5E6068' }}>{ask.length ? 'ยังไม่นับยอด · ยืนยันใบเสร็จด้านล่างก่อน' : d.vendors.length ? 'เดือนนี้ไม่มียอดต้องจ่าย' : d.boxes.length ? 'ยังไม่พบใบเสร็จค่าระบบในกล่องเมลที่เชื่อม' : mail ? 'เชื่อม Gmail ที่รับใบเสร็จ แล้วยอดรวมของเดือนจะขึ้นที่นี่' : 'ยังตรวจอัตโนมัติไม่ได้ · ระบบอ่านใบเสร็จจาก Gmail ยังไม่เปิดใช้'}</span>}
    </div>
    {d && (sums(d.paid) || sums(d.expected)) && <div style={{ fontSize: 12, color: '#5E6068' }}>{[sums(d.paid) && 'มีใบเสร็จแล้ว ' + sums(d.paid), sums(d.expected) && 'รอบิล ' + sums(d.expected) + ' (ประมาณจากเดือนก่อน)'].filter(Boolean).join(' · ')}</div>}
    {vis === 'num' && <button type="button" onClick={() => setFull(false)} style={{ ...link, alignSelf: 'flex-end' }}>ย่อ</button>}
    {scan && <div role="status" style={{ fontSize: 12, color: '#6E56CF' }}>{scan}</div>}
    {err && <div role="alert" style={{ color: '#D93036' }}>{err} <button type="button" onClick={() => call('/api/subs')} style={link}>ลองใหม่</button></div>}
    {ask.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderRadius: 14, background: '#F7F5FD' }}>
      <span style={{ fontWeight: 600 }}>พบใบเสร็จใหม่ {ask.length} เจ้า · เป็นค่าระบบของคุณไหม</span>
      {ask.map((v: any) => <div key={v.key} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ flex: '1 1 180px', minWidth: 0, overflowWrap: 'anywhere' }}><b style={{ fontWeight: 600 }}>{v.name}</b> {money(v.last.amount, v.last.currency)}<span style={{ display: 'block', fontSize: 12, color: '#6F727A' }}>{day(v.last.at)} · {v.key.split('@').pop()} · {v.n} ฉบับ · {v.boxes.map((b: string) => b.replace('Gmail · ', '')).join(', ')}</span></span>
        <button type="button" disabled={busy} onClick={() => rule(v.key, 'month')} aria-label={v.name + ' จ่ายทุกเดือน'} style={{ ...pill, background: '#18181B', color: '#fff', border: 0 }}>จ่ายทุกเดือน</button>
        <button type="button" disabled={busy} onClick={() => rule(v.key, 'once')} aria-label={v.name + ' นับเฉพาะเดือนที่จ่าย'} style={pill}>นับเฉพาะเดือนที่จ่าย</button>
        <button type="button" disabled={busy} onClick={() => rule(v.key, 'no')} aria-label={v.name + ' ไม่ใช่ค่าระบบ'} style={{ ...pill, color: '#5E6068' }}>ไม่ใช่</button>
      </div>)}
    </div>}
    {on.map((v: any) => <div key={v.key} style={{ ...row, opacity: v.state ? 1 : .55 }}>
      <span style={{ flex: '1 1 140px', minWidth: 0, fontWeight: 500, overflowWrap: 'anywhere' }}>{v.name}<span style={{ marginLeft: 8, fontSize: 12, color: v.state === 'wait' ? '#B26A00' : '#8A8D96', fontWeight: 400 }}>{v.state === 'wait' ? 'รอบิลเดือนนี้' : v.state === 'paid' ? 'ใบเสร็จ ' + day(v.last.at) : 'เดือนนี้ไม่มีใบเสร็จ'}</span></span>
      <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{sums(v.state === 'paid' ? v.now : v.before)}</span>
      <button type="button" disabled={busy} aria-label={'เปลี่ยนวิธีนับ ' + v.name} onClick={() => rule(v.key, '')} style={{ ...link, color: '#5E6068' }}>เปลี่ยน</button>
    </div>)}
    {d?.boxes.length > 0 && <div style={{ ...row, fontSize: 12, color: '#6F727A' }}>
      {d.boxes.map((b: any) => <span key={b.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: b.status === 'error' ? '#D93036' : '#1F9D63' }} />{b.name.replace('Gmail · ', '')}{b.status === 'error' && <span style={{ color: '#D93036' }}>{b.last_error}</span>}<button type="button" aria-label={'เลิกเชื่อม ' + b.name} onClick={() => drop(b)} style={{ ...link, color: '#5E6068' }}>เลิกเชื่อม</button></span>)}
      <button type="button" disabled={!!scan} onClick={() => check(d.boxes)} style={link}>ตรวจใหม่</button>
      {(d.unread > 0 || d.untrusted > 0) && <span style={{ flexBasis: '100%' }}>{[d.unread > 0 && 'อ่านยอดไม่ได้ ' + d.unread + ' ฉบับ (ยอดอยู่ในไฟล์แนบ)', d.untrusted > 0 && 'ข้าม ' + d.untrusted + ' ฉบับที่ยืนยันผู้ส่งไม่ได้'].filter(Boolean).join(' · ')}</span>}
      {no.length > 0 && <details style={{ flexBasis: '100%' }}><summary style={{ cursor: 'pointer' }}>ไม่นับ {no.length} เจ้า</summary>{no.map((v: any) => <span key={v.key} style={{ marginRight: 12 }}>{v.name} <button type="button" disabled={busy} aria-label={'กลับมาพิจารณา ' + v.name} onClick={() => rule(v.key, '')} style={link}>เปลี่ยน</button></span>)}</details>}
    </div>}
  </section>);
}
