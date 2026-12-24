'use client';
// กล่อง Subscription บนหน้าภาพรวม · นับเฉพาะที่ตัดรายเดือนหรือมีข้อความเตือน อ่านจาก Gmail ที่เชื่อมไว้ · คนสั่งไม่นับได้ · /api/subs
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from './fx';
const F = "Inter,'Noto Sans Thai',system-ui,sans-serif";
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const money = (n: number, c: string) => (c === 'USD' ? '$' : '฿') + n.toLocaleString('th-TH', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
const sums = (m: Record<string, number>) => Object.entries(m).filter(([, n]) => n > 0).map(([c, n]) => money(n, c)).join(' + ');
const day = (t: string) => new Date(t.length === 10 ? t + 'T12:00:00+07:00' : t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' });
const pill = { minHeight: 32, padding: '0 12px', borderRadius: 999, border: '1px solid #E1E1E6', background: '#fff', color: '#18181B', font: `500 12px ${F}`, cursor: 'pointer' };
const money2 = (x: any) => x ? money(x.amount, x.currency) : '';
const WHAT: Record<string, string> = { paid: 'ตัดแล้ว', due: 'เตือนจ่าย', failed: 'ตัดไม่สำเร็จ' };
const link = { border: 0, background: 'none', padding: '6px 4px', font: `600 12px ${F}`, cursor: 'pointer', color: '#6E56CF', textDecoration: 'none' };
export function SubsBoard({ vis }: { vis?: string }) {
  const [full, setFull] = useState(false);
  const [d, setD] = useState<any>(null), [hook, setHook] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [mail, setMail] = useState(false), [scan, setScan] = useState(''), alive = useRef(true);
  const call = async (url: string, init?: RequestInit) => {
    setErr(''); setBusy(true);
    try { const r = await fetch(url, init), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.say ?? 'โหลดไม่สำเร็จ ลองใหม่อีกครั้ง'); setD((v: any) => ({ mouse: v?.mouse, fx: v?.fx, ...j })); return true; }
    catch (e: any) { setErr(e.message || 'เชื่อมต่อไม่ได้'); return false; } finally { setBusy(false); }
  };
  const check = async (boxes: any[]) => {
    setErr(''); const bad: string[] = [];
    for (const b of boxes) for (let i = 0, read = 0; i < 15 && alive.current; i++) {
      setScan('กำลังตรวจ…' + (read ? ' ' + read : ''));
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
  // ยอดรวมแสดงเป็นบาทสกุลเดียว (≈ เมื่อแปลงจากดอลลาร์) · ไม่มีเรทจาก server = แสดงแยกสกุลตามจริง
  const rate = d?.fx?.rate as number | undefined, baht = (m: Record<string, number>): Record<string, number> => rate && m?.USD > 0 ? { THB: Math.round((m.THB ?? 0) + m.USD * rate) } : m ?? {};
  const about = (m: Record<string, number>) => rate && m?.USD > 0 ? '≈ ' : '', rateSay = rate && d.total?.USD > 0 ? 'เรท ' + rate + ' บาทต่อดอลลาร์ ณ ' + d.fx.date : undefined;
  // แบบตัวเลข: ยอดของเดือนอย่างเดียว กดแล้วเปิดรายการเต็ม
  const chip = vis === 'chip';
  if ((vis === 'num' || chip) && !full) {
    const sum = Object.entries(baht(d?.total)).filter(([, n]) => n > 0), miss = d?.missing?.length ?? 0, late = (d?.vendors ?? []).some((v: any) => v.on && v.state === 'failed');
    if (chip) return (<button type="button" className="ov-chip" onClick={() => setFull(true)} aria-label="Subscription เดือนนี้ กดเพื่อดูรายการ" title={rateSay} style={{ minHeight: 30, padding: '0 11px', border: 0, borderRadius: 999, background: '#fff', boxShadow: '0 1px 2px rgba(16,16,24,.06)', color: '#5E6068', font: `12px ${F}`, display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', cursor: 'pointer' }}>
      Subscription<b style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: late || err ? '#D93036' : '#18181B' }}>{sum.length ? about(d.total) + sum.map(([c, n]) => money(Number(n), c)).join(' + ') : '—'}</b>{miss > 0 && <b style={{ fontWeight: 600, color: '#8A5200' }}>ตกหล่น {miss}</b>}
    </button>);
    return (<button type="button" onClick={() => setFull(true)} aria-label="Subscription เดือนนี้ กดเพื่อดูรายการ" title={rateSay} style={{ border: 0, background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 2, font: `13px/1.45 ${F}`, color: '#18181B' }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: '#6F727A' }}>Subscription</span>
      {(sum.length ? sum : [['', 0]]).map(([c, n]) => <span key={String(c)} style={{ fontSize: 24, fontWeight: 600, letterSpacing: -.6, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums', color: late || err ? '#D93036' : '#18181B' }}>{c ? about(d.total) + money(Number(n), String(c)) : '—'}</span>)}
      {miss > 0 && <span style={{ alignSelf: 'flex-start', padding: '2px 9px', borderRadius: 999, background: '#FFF3E0', color: '#8A5200', fontSize: 12, fontWeight: 600 }}>ตกหล่น {miss}</span>}
    </button>);
  }
  const link2 = () => { location.href = '/api/oauth/gmail?ws=' + encodeURIComponent((window as any).__hooseEco4?.cur?.() ?? ''); };
  const rule = (key: string, r: string) => call('/api/subs/rule', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key, rule: r }) });
  const drop = async (b: any) => { if (!confirm('เลิกเชื่อม ' + b.name + '? ใบเสร็จที่อ่านจากกล่องนี้จะไม่ถูกนับอีก')) return; const r = await fetch('/api/sources/' + b.id, { method: 'DELETE' }).catch(() => null); if (!r?.ok) return setErr('เลิกเชื่อมไม่สำเร็จ ลองใหม่อีกครั้ง'); const said = await r.json().catch(() => ({})); await call('/api/subs'); if (said.revoked === false) setErr('เลิกเชื่อมแล้ว แต่ถอนสิทธิ์ที่ Google ให้ไม่ได้ · ถอนได้ที่ myaccount.google.com/permissions'); };
  const post = async (url: string, b: any) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).catch(() => null), j = await r?.json().catch(() => ({})); if (!r?.ok) { setErr(j?.say ?? 'ไม่สำเร็จ ลองใหม่อีกครั้ง'); return null; } setErr(''); return j; };
  const webhook = async () => { const j = await post('/api/subs/hook', { ws: (window as any).__hooseEco4?.cur?.() ?? '' }); if (!j) return; const url = location.origin + j.path; setHook(url); navigator.clipboard?.writeText(url).then(() => toast('คัดลอก Webhook แล้ว')).catch(() => {}); };
  const mouse = async (v: boolean) => { const j = await post('/api/subs/mouse', { on: v }); if (j) setD((x: any) => ({ ...x, mouse: j.mouse })); };
  const on = (d?.vendors ?? []).filter((v: any) => v.on), off = (d?.vendors ?? []).filter((v: any) => !v.on), miss = d?.missing ?? [], row = { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' as const, borderTop: '1px solid #F2F2F5', paddingTop: 8 };
  const totals = d ? Object.entries(baht(d.total)).filter(([, n]) => n > 0) : [];
  const order: Record<string, number> = { failed: 0, due: 1, wait: 2, paid: 3, later: 4, quiet: 5 };
  const says = (v: any) => v.state === 'failed' ? 'ตัดไม่สำเร็จ' : v.state === 'due' ? (v.next?.due_on ? 'ตัด ' + day(v.next.due_on) : 'เตือนจ่าย') : v.state === 'later' ? 'เริ่ม ' + day(v.next.due_on) : v.state === 'wait' ? 'รอตัด' : v.state === 'paid' ? 'ตัดแล้ว ' + day(v.last.at) : 'ไม่มีรายการ';
  const tone = (s: string) => s === 'failed' ? '#D93036' : s === 'due' ? '#B26A00' : '#8A8D96';
  const panel = (<section aria-label="Subscription" style={{ padding: '20px 22px', borderRadius: 22, background: '#fff', boxShadow: '0 1px 3px rgba(16,16,24,.05)', display: 'flex', flexDirection: 'column', gap: 12, font: `13px/1.45 ${F}`, color: '#18181B' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <span style={{ flex: '1 1 auto', fontSize: 12, fontWeight: 600, color: '#8A8D96' }}>Subscription{d ? ' · ' + MONTHS[d.month - 1] : ''}</span>
      {mail && d && !d.boxes.length && <button type="button" onClick={link2} style={link}>+ เชื่อม Gmail</button>}
    </div>
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, flexWrap: 'wrap' }}>
      {!d ? <span style={{ color: '#8A8D96' }}>{err ? '—' : 'กำลังโหลด…'}</span> : totals.length ? totals.map(([c, n]) => <span key={c} style={{ fontSize: 30, fontWeight: 600, letterSpacing: -1, fontVariantNumeric: 'tabular-nums' }}>{about(d.total) + money(n, c)}</span>) : <span style={{ color: '#5E6068' }}>{d.vendors.length || d.boxes.length ? 'ไม่มียอด' : mail ? 'ยังไม่ได้เชื่อม' : 'Gmail ยังไม่เปิดใช้'}</span>}
    </div>
    {d && (sums(d.paid) || sums(d.expected) || sums(d.owed)) && <div style={{ fontSize: 12, color: '#5E6068' }}>{[sums(d.paid) && 'ตัดแล้ว ' + about(d.paid) + sums(baht(d.paid)), sums(d.expected) && 'รอตัด ' + about(d.expected) + sums(baht(d.expected))].filter(Boolean).join(' · ')}{sums(d.owed) && <span style={{ color: '#D93036' }}> · ค้างจ่าย {about(d.owed) + sums(baht(d.owed))}</span>}</div>}
    {(vis === 'num' || chip) && <button type="button" onClick={() => setFull(false)} style={{ ...link, alignSelf: 'flex-end' }}>ย่อ</button>}
    {scan && <div role="status" style={{ fontSize: 12, color: '#6E56CF' }}>{scan}</div>}
    {err && <div role="alert" style={{ color: '#D93036' }}>{err} <button type="button" onClick={() => call('/api/subs')} style={link}>ลองใหม่</button></div>}
    {[...on].sort((a: any, b: any) => order[a.state] - order[b.state]).map((v: any) => <details key={v.key} style={{ borderTop: '1px solid #F2F2F5', paddingTop: 8 }}>
      <summary style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', listStyle: 'none' }}>
        <span style={{ flex: '1 1 0', minWidth: 0, fontWeight: 500, overflowWrap: 'anywhere' }}>{v.name}<span style={{ display: 'block', fontSize: 12, fontWeight: 400, color: tone(v.state) }}>{says(v)}{v.cards.length ? ' · ' + v.cards.join(', ') : ''}</span></span>
        <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{v.next ? money2(v.next) : sums(v.now) || money2(v.last)}</span>
        <span aria-hidden="true" style={{ color: '#6E56CF', fontSize: 12 }}>▾</span>
      </summary>
      <div style={{ padding: '6px 0 2px', fontSize: 12, color: '#5E6068' }}>
        {v.trail.map((t: any, i: number) => <div key={i} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: '3px 0' }}><span style={{ width: 52 }}>{day(t.at)}</span><span style={{ flex: '1 1 0', minWidth: 0, color: t.sig === 'failed' ? '#D93036' : undefined }}>{WHAT[t.sig]}{t.card ? ' · ' + t.card : ''}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{money2(t)}</span></div>)}
        <button type="button" disabled={busy} aria-label={v.name + ' ไม่ใช่ Subscription'} onClick={() => rule(v.key, 'no')} style={{ ...link, color: '#5E6068' }}>ไม่นับ</button>
      </div>
    </details>)}
    {miss.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderRadius: 14, background: '#FFF6E5' }}>
      <span style={{ fontWeight: 600 }}>ตกหล่น {miss.length}</span>
      {miss.map((v: any) => <div key={v.key} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ flex: '1 1 160px', minWidth: 0, overflowWrap: 'anywhere' }}><b style={{ fontWeight: 600 }}>{v.name}</b><span style={{ display: 'block', fontSize: 12, color: '#6F727A' }}>{day(v.at)} · ไม่มียอด</span></span>
        {mail && <button type="button" aria-label={'เชื่อมบัญชีของ ' + v.name + ' เอง'} onClick={link2} style={pill}>เชื่อมเอง</button>}
      </div>)}
    </div>}
    {d && <div style={{ ...row, fontSize: 12, color: '#6F727A' }}>
      {d.boxes.map((b: any) => <span key={b.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: b.status === 'error' ? '#D93036' : '#1F9D63' }} />{b.name.replace('Gmail · ', '')}{b.status === 'error' && <span style={{ color: '#D93036' }}>{b.last_error}</span>}<button type="button" aria-label={'เลิกเชื่อม ' + b.name} onClick={() => drop(b)} style={{ ...link, color: '#5E6068' }}>เลิกเชื่อม</button></span>)}
      {d.boxes.length > 0 && <button type="button" disabled={!!scan} onClick={() => check(d.boxes)} style={link}>ตรวจใหม่</button>}
      <button type="button" onClick={webhook} style={link}>Webhook</button>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}><input type="checkbox" checked={!!d.mouse} onChange={(e) => mouse(e.target.checked)} />ให้ Mouse เห็น</label>
      {hook && <div style={{ flexBasis: '100%' }}><input aria-label="ที่อยู่ Webhook บิล" readOnly value={hook} onFocus={(e) => e.target.select()} style={{ width: '100%', boxSizing: 'border-box', padding: '6px 8px', borderRadius: 8, border: '1px solid #E1E1E6', font: `12px ${F}` }} /><code style={{ display: 'block', marginTop: 4, overflowWrap: 'anywhere' }}>{'POST {"app","amount","currency","status","monthly"}'}</code></div>}
      {off.length > 0 && <details style={{ flexBasis: '100%' }}><summary style={{ cursor: 'pointer' }}>ไม่นับ {off.length}</summary>{off.map((v: any) => <div key={v.key}>{v.name} {money2(v.last)} <button type="button" disabled={busy} aria-label={'นับ ' + v.name + ' ด้วย'} onClick={() => rule(v.key, 'month')} style={link}>นับด้วย</button></div>)}</details>}
    </div>}
  </section>);
  // ป้ายบนหัวหน้า: รายการเต็มเปิดเป็นหน้าต่างทับ กดพื้นหลัง หรือ Esc เพื่อปิด
  return !chip ? panel : createPortal(<div role="dialog" aria-modal="true" aria-label="Subscription" onClick={(e) => { if (e.target === e.currentTarget) setFull(false); }} onKeyDown={(e) => { if (e.key === 'Escape') setFull(false); }} style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(16,16,24,.28)', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '72px 12px' }}>
    <div tabIndex={-1} ref={(el) => { if (el && !el.contains(document.activeElement)) el.focus(); }} style={{ width: 'min(440px,100%)', maxHeight: '100%', overflow: 'auto', borderRadius: 22, outline: 'none' }}>{panel}</div>
  </div>, document.body);
}
