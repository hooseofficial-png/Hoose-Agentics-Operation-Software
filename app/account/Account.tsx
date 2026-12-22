'use client';
import { useEffect, useState } from 'react';
const NAME: Record<string, string> = { ask: 'ถาม', think: 'คิด', team: 'ประชุมทีม', deliver: 'ส่งมอบ', agent: 'สร้าง Agent', fix: 'แก้ผลงาน' };
export function Account({ owner }: { owner: boolean }) {
  const [d, setD] = useState<any>(null), [ai, setAi] = useState<any>(null), [msg, setMsg] = useState('');
  const loadAi = () => fetch('/api/admin/ai').then((r) => r.ok ? r.json() : null).then(setAi);
  useEffect(() => { fetch('/api/usage').then((r) => r.json()).then(setD); if (owner) loadAi(); }, [owner]);
  const toggle = async (enabled: boolean) => { await fetch('/api/admin/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ enabled }) }); setMsg(enabled ? 'เปิด AI แล้ว' : 'ปิด AI แล้ว'); loadAi(); };
  if (!d) return <p className="mut">กำลังโหลด…</p>;
  const h = ai?.health;
  return (<>
    <h1>บัญชี</h1><p className="mut" style={{ margin: '0 0 20px' }}>{d.user.name} · {d.user.email}</p>
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', alignItems: 'start' }}>
      <section className="card"><h2>แพ็กเกจ</h2><div style={{ fontSize: 22, fontWeight: 600 }}>{d.plan.name}</div><p className="mut">{d.plan.id === 'owner' ? 'ใช้ Claude API ของเจ้าของ ไม่จำกัด' : `เหลือ ${d.plan.credits_left} credits`}</p>
        {d.plan.id !== 'owner' && <div className="grid" style={{ gap: 8 }}>{d.plans.map((p: any) => <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', padding: 12, border: '1px solid var(--line)', borderRadius: 14, background: p.id === d.plan.id ? '#F4F4F6' : '#fff' }}><span><b>{p.name}</b> · {p.credits.toLocaleString('th-TH')} credits{p.id === 'free' ? ' ครั้งเดียว' : '/เดือน'}</span><span>{p.price_thb ? p.price_thb.toLocaleString('th-TH') + ' บาท' : 'ฟรี'}</span></div>)}<p className="mut" style={{ margin: 0, fontSize: 12 }}>การชำระเงินจะเปิดในรอบถัดไป · ตอนนี้ติดต่อทีม HOOSE เพื่ออัปเกรด</p></div>}
      </section>
      <section className="card"><h2>ราคาต่อคำสั่ง</h2>{d.prices.filter((p: any) => NAME[p.id]).map((p: any) => <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderTop: '1px solid var(--line)' }}><span>{NAME[p.id]}</span><span>{p.credits} credits</span></div>)}</section>
      <section className="card"><h2>ใช้ล่าสุด</h2>{d.calls.length ? d.calls.map((c: any, i: number) => <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderTop: '1px solid var(--line)' }}><span>{NAME[c.action] ?? c.action}</span><span className="mut">{c.status === 'refunded' ? 'คืนแล้ว' : '−' + c.credits} · {new Date(c.at).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' })}</span></div>) : <p className="mut">ยังไม่เคยใช้</p>}</section>
      {owner && ai && <section className="card"><h2>เจ้าของ · การเชื่อม Claude</h2>
        {[['ฐานข้อมูล', h?.database], ['ANTHROPIC_API_KEY ใช้ได้', h?.key], ['เห็นโมเดลครบ', h && Object.values(h.models).length > 0 && Object.values(h.models).every(Boolean)], ['เปิด AI', ai.settings?.enabled]].map(([t, ok]) => <div key={String(t)} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderTop: '1px solid var(--line)' }}><span>{t}</span><span className={ok ? 'okc' : 'err'}>{ok ? 'พร้อม' : 'ยังไม่พร้อม'}</span></div>)}
        <p className="mut">ใช้ไปเดือนนี้ ${Number(ai.spentUsd).toFixed(4)} จากเพดาน ${ai.settings?.month_cap_usd}</p>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><button className="btn" disabled={!h?.key || ai.settings?.enabled} onClick={() => toggle(true)}>เปิด AI</button><button className="btn2" disabled={!ai.settings?.enabled} onClick={() => toggle(false)}>ปิด AI</button>{msg && <span className="okc">{msg}</span>}</div>
        {!h?.key && <p className="mut" style={{ fontSize: 12 }}>ใส่ ANTHROPIC_API_KEY ใน Vercel → Project → Settings → Environment Variables แล้ว Redeploy</p>}
      </section>}
    </div>
  </>);
}
