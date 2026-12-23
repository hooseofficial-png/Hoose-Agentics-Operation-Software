'use client';
// แดชบอร์ดสดบนหน้าภาพรวม: ข้อมูลจากแอปที่เชื่อม งาน AI และ credits · รับผ่านสตรีม /api/live ไม่ต้องกดรีเฟรช
import { useEffect, useRef, useState } from 'react';
import { LOGO, NAME } from './Connect';
const F = "Inter,'Noto Sans Thai',system-ui,sans-serif";
const store = () => (window as any).__hooseEco4;
const secs = (t?: string) => t ? Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 1000)) : null;
const ago = (t?: string) => { const s = secs(t); if (s == null) return 'ยังไม่มีข้อมูลเข้า'; return s < 5 ? 'เมื่อกี้' : s < 60 ? s + ' วินาทีก่อน' : s < 3600 ? Math.floor(s / 60) + ' นาทีก่อน' : s < 86400 ? Math.floor(s / 3600) + ' ชม.ก่อน' : Math.floor(s / 86400) + ' วันก่อน'; };
const ACT: Record<string, string> = { ask: 'ตอบคำถาม', act: 'วางขั้นตอน', think: 'คิดตาม Process', agent: 'สร้าง Agent', deliver: 'ทำผลงาน', deliver_ref: 'ทำผลงานจากไฟล์', fix: 'แก้ผลงาน', pool: 'ผสม Pool', team: 'ประชุมทีม', train: 'เทรน Agent', client_sum: 'สรุปลูกค้า', create: 'สร้างของใหม่', refine: 'ปรับของเดิม', brief: 'วางโครงห้อง', run: 'รันงานของห้อง', meet: 'ประชุมทุกฝ่าย' };
// หน้าเว็บของแต่ละแอป: กดจาก Overview แล้วไปที่แอปนั้นได้
const SITE: Record<string, string> = { github: 'https://github.com', google: 'https://drive.google.com', gmail: 'https://mail.google.com', notion: 'https://www.notion.so', clickup: 'https://app.clickup.com', linear: 'https://linear.app', canva: 'https://www.canva.com', supabase: 'https://supabase.com/dashboard', neon: 'https://console.neon.tech', sentry: 'https://sentry.io', stripe: 'https://dashboard.stripe.com', vercel: 'https://vercel.com/dashboard', calendly: 'https://calendly.com/app' };
export function LiveBoard() {
  const [d, setD] = useState<any>(null), [on, setOn] = useState(false), [, tick] = useState(0), [ws, setWs] = useState(() => store()?.cur?.() ?? ''), [flash, setFlash] = useState<Record<string, number>>({});
  const seen = useRef<Record<string, string>>({}), first = useRef(true);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 1000); const off = store()?.on(() => setWs(store().cur())); return () => { clearInterval(t); off?.(); }; }, []);
  useEffect(() => {
    if (!ws) return; first.current = true; seen.current = {};
    let es: EventSource, off = false; const open = () => { if (off) return; es = new EventSource('/api/live?ws=' + encodeURIComponent(ws)); 
    es.onopen = () => setOn(true); es.onerror = () => setOn(false);
    es.onmessage = (e) => {
      const x = JSON.parse(e.data); setD(x); setOn(true);
      // ข้อมูลใหม่เข้ามา: กระพริบการ์ดนั้น และแจ้งเตือนมุมขวาบน
      const fresh: any[] = [];
      for (const s of x.sources) { const at = s.latest?.at; if (at && seen.current[s.id] && seen.current[s.id] !== at) fresh.push(s); if (at) seen.current[s.id] = at; }
      if (!first.current && fresh.length) { setFlash((f) => ({ ...f, ...Object.fromEntries(fresh.map((s) => [s.id, Date.now()])) })); store()?.set((v: any) => ({ notes: [...fresh.map((s) => ({ id: 'lv' + Date.now().toString(36) + s.id.slice(0, 4), text: (NAME[s.app] ?? s.name) + ': ' + (s.latest.title || 'ข้อมูลใหม่เข้ามา'), page: 'Main', st: 'ok', at: Date.now() })), ...(v.notes ?? [])].slice(0, 30) })); }
      first.current = false;
    };
    };
    // Workspace ที่เพิ่งสร้าง: บันทึกให้ถึง server ก่อนเปิดสตรีม
    Promise.resolve((window as any).__ecoFlush?.()).catch(() => {}).then(open); return () => { off = true; es?.close(); };
  }, [ws]);
  const v = store()?.get() ?? {}, running = (v.assets ?? []).filter((a: any) => a.ai === 'run').length + (d?.ai?.running ?? 0), src = d?.sources ?? [], today = src.reduce((n: number, s: any) => n + (s.today ?? 0), 0);
  const tiles: [string, string, string][] = [['งาน AI วันนี้', String(d?.ai?.today ?? '–'), 'ครั้ง'], ['กำลังทำอยู่', String(running), 'งาน'], ['credits', d ? (d.plan === 'owner' ? '∞' : Number(d.credits).toLocaleString('th-TH')) : '–', d?.plan === 'owner' ? 'Unlock Premium' : 'เหลือ'], ['แอปที่เชื่อม', String(src.filter((s: any) => s.status !== 'error').length), 'แหล่ง'], ['ข้อมูลเข้า 24 ชม.', String(today), 'รายการ'], ['ปัญหา', String(d?.bad ?? '–'), 'เรื่อง']];
  return (<section aria-label="แดชบอร์ดสด" style={{ boxSizing: 'border-box', border: '1px solid #ECECF0', borderRadius: 20, background: '#fff', boxShadow: '0 1px 2px rgba(16,16,24,.04)', padding: '18px 20px 20px', display: 'flex', flexDirection: 'column', gap: 14, font: `13px/1.45 ${F}`, color: '#18181B' }}>
    <style>{'@keyframes lvp{0%{box-shadow:0 0 0 0 rgba(31,157,99,.5)}70%{box-shadow:0 0 0 8px rgba(31,157,99,0)}100%{box-shadow:0 0 0 0 rgba(31,157,99,0)}}@keyframes lvf{from{background:#EAF7F0}to{background:#FAFAFB}}'}</style>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600, flex: '1 1 auto' }}>การปฏิบัติงานตอนนี้</h2>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 10px', borderRadius: 999, background: on ? '#E9F7F0' : '#F4F4F6', color: on ? '#1B7F51' : '#6F727A', fontSize: 12, fontWeight: 600 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: on ? '#1F9D63' : '#A1A1AA', animation: on ? 'lvp 1.6s infinite' : 'none' }} />{on ? 'LIVE' : 'กำลังต่อ…'}</span>
      <span style={{ fontSize: 12, color: '#6F727A', fontVariantNumeric: 'tabular-nums' }}>{new Date().toLocaleTimeString('th-TH')}</span>
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 }}>
      {tiles.map(([k, n, u]) => <div key={k} style={{ padding: '12px 14px', borderRadius: 14, background: '#FAFAFB' }}><div style={{ fontSize: 12, color: '#6F727A' }}>{k}</div><div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}><span style={{ fontSize: 24, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{n}</span><span style={{ fontSize: 12, color: '#8A8D96' }}>{u}</span></div></div>)}
    </div>
    {d?.top?.length ? <a href="/Problems.dc.html" aria-label={'ดูปัญหาทั้งหมด ' + d.bad + ' เรื่อง'} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '12px 14px', borderRadius: 14, border: '1px solid #F3C9CB', background: '#FFF8F8', color: 'inherit', textDecoration: 'none' }}>{d.top.map((x: any) => <span key={x.id} style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}><span style={{ flex: 'none', width: 8, height: 8, borderRadius: 4, background: x.level === 'high' ? '#D93036' : x.level === 'mid' ? '#E8890C' : '#A1A1AA' }} /><b style={{ fontWeight: 600, flex: 'none' }}>{x.source}</b><span style={{ minWidth: 0, overflowWrap: 'anywhere', color: '#5E6068' }}>{x.text}</span></span>)}</a> : null}
    {src.length ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))', gap: 10 }}>
      {src.map((s: any) => { const age = secs(s.last_at), live = s.status !== 'error' && age != null && age < 600, lines = String(s.latest?.body ?? '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 3);
        const site = SITE[s.app] ?? '';
        return <div key={s.id} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 14, borderRadius: 14, background: '#FAFAFB', border: '1px solid #F0F0F3', animation: flash[s.id] && Date.now() - flash[s.id] < 2500 ? 'lvf 2.5s ease-out' : 'none' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>{LOGO[s.app] ? <img src={'/_blob/' + LOGO[s.app] + '.png'} alt="" width={24} height={24} style={{ objectFit: 'contain', borderRadius: 6 }} /> : <span style={{ width: 24, height: 24, borderRadius: 6, background: '#18181B', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 600 }}>{(s.name || '?')[0]}</span>}
            <span style={{ flex: 1, minWidth: 0, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
            <span title={s.status === 'error' ? s.last_error : ''} style={{ width: 8, height: 8, borderRadius: 4, background: s.status === 'error' ? '#D93036' : live ? '#1F9D63' : '#E8890C', animation: live ? 'lvp 1.6s infinite' : 'none' }} /></div>
          <div style={{ fontSize: 12, color: s.status === 'error' ? '#D93036' : '#6F727A' }}>{s.status === 'error' ? s.last_error : 'อัปเดต ' + ago(s.last_at) + ' · วันนี้ ' + (s.today ?? 0) + ' รายการ'}</div>
          {s.latest && <div style={{ fontSize: 12, lineHeight: 1.5 }}><div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.latest.title}</div>{lines.map((l, i) => <div key={i} style={{ color: '#5E6068', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l}</div>)}</div>}
          <div style={{ marginTop: 'auto', display: 'flex', gap: 14, fontSize: 12, fontWeight: 600 }}>{site && <a href={site} target="_blank" rel="noopener noreferrer" aria-label={'เปิด ' + s.name + ' ในแท็บใหม่'} style={{ color: '#6E56CF', textDecoration: 'none' }}>เปิดแอป ↗</a>}<a href="/Connect.dc.html" aria-label={'จัดการการเชื่อม ' + s.name} style={{ color: '#5E6068', textDecoration: 'none' }}>จัดการ</a></div>
        </div>; })}
    </div> : <div style={{ padding: 16, borderRadius: 14, background: '#FAFAFB', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}><span style={{ flex: '1 1 260px', color: '#5E6068' }}>ยังไม่มีแอปที่เชื่อม · เชื่อมแอปที่ใช้อยู่ แล้วสถานะและข้อมูลล่าสุดจะขึ้นที่นี่แบบสด</span><a href="/Connect.dc.html" style={{ minHeight: 36, padding: '0 16px', borderRadius: 999, background: '#18181B', color: '#fff', display: 'inline-flex', alignItems: 'center', fontWeight: 500, textDecoration: 'none' }}>ไปหน้า Connect</a></div>}
    {d?.ai?.recent?.length ? <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12, color: '#5E6068' }}><span style={{ fontWeight: 600, color: '#18181B' }}>Claude ล่าสุด</span>{d.ai.recent.map((r: any, i: number) => <span key={i} style={{ padding: '2px 8px', borderRadius: 999, background: r.status === 'open' ? '#F0EEFB' : r.status === 'refunded' ? '#FDECEC' : '#F4F4F6' }}>{ACT[r.action] ?? r.action} · {r.status === 'open' ? 'กำลังทำ' : r.status === 'refunded' ? 'ไม่สำเร็จ' : ago(r.at)}</span>)}</div> : null}
  </section>);
}
