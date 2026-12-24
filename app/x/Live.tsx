'use client';
// กล่องสดบนหน้าภาพรวม: สถานะระบบ (ทุกแอปที่เชื่อม กดเปิดได้) และการปฏิบัติงานตอนนี้ (งาน AI ปัญหา) · รับผ่านสตรีม /api/live ไม่ต้องกดรีเฟรช
import { useEffect, useState } from 'react';
import { LOGO, NAME } from './Connect';
const F = "Inter,'Noto Sans Thai',system-ui,sans-serif";
const store = () => (window as any).__hooseEco4;
const secs = (t?: string) => t ? Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 1000)) : null;
const ago = (t?: string) => { const s = secs(t); if (s == null) return 'ยังไม่มีข้อมูลเข้า'; return s < 5 ? 'เมื่อกี้' : s < 60 ? s + ' วินาทีก่อน' : s < 3600 ? Math.floor(s / 60) + ' นาทีก่อน' : s < 86400 ? Math.floor(s / 3600) + ' ชม.ก่อน' : Math.floor(s / 86400) + ' วันก่อน'; };
const ACT: Record<string, string> = { ask: 'ตอบคำถาม', act: 'วางขั้นตอน', think: 'คิดตาม Process', agent: 'สร้าง Agent', deliver: 'ทำผลงาน', deliver_ref: 'ทำผลงานจากไฟล์', fix: 'แก้ผลงาน', pool: 'ผสม Pool', team: 'ประชุมทีม', train: 'เทรน Agent', client_sum: 'สรุปลูกค้า', create: 'สร้างของใหม่', refine: 'ปรับของเดิม', brief: 'วางโครงห้อง', run: 'รันงานของห้อง', meet: 'ประชุมทุกฝ่าย' };
// หน้าเว็บของแต่ละแอป: กดจาก Overview แล้วไปที่แอปนั้นได้
const SITE: Record<string, string> = { github: 'https://github.com', google: 'https://drive.google.com', gmail: 'https://mail.google.com', notion: 'https://www.notion.so', clickup: 'https://app.clickup.com', linear: 'https://linear.app', canva: 'https://www.canva.com', supabase: 'https://supabase.com/dashboard', neon: 'https://console.neon.tech', sentry: 'https://sentry.io', stripe: 'https://dashboard.stripe.com', vercel: 'https://vercel.com/dashboard', calendly: 'https://calendly.com/app', line: 'https://manager.line.biz' };
type Live = { d: any; on: boolean; flash: Record<string, number> };
let now: Live = { d: null, on: false, flash: {} }, stop: (() => void) | null = null; const ears = new Set<() => void>();
const say = (x: Partial<Live>) => { now = { ...now, ...x }; ears.forEach((f) => f()); };
// สตรีมเดียวใช้ร่วมกันทุกกล่อง · เปิดเมื่อมีกล่องแรก ปิดเมื่อไม่มีกล่องไหนใช้
function start() {
  let es: EventSource | null = null, ws = '', turn = 0;
  const open = () => {
    const id = store()?.cur?.() ?? ''; if (!id || id === ws) return; ws = id; const mine = ++turn, seen: Record<string, string> = {}; let first = true; es?.close(); es = null; say({ d: null, on: false, flash: {} });
    // Workspace ที่เพิ่งสร้าง: บันทึกให้ถึง server ก่อนเปิดสตรีม
    Promise.resolve((window as any).__ecoFlush?.()).catch(() => {}).then(() => {
      if (mine !== turn) return; es = new EventSource('/api/live?ws=' + encodeURIComponent(id)); es.onopen = () => say({ on: true }); es.onerror = () => say({ on: false });
      es.onmessage = (e) => {
        const x = JSON.parse(e.data), fresh: any[] = [];
        // ข้อมูลใหม่เข้ามา: กระพริบกล่องนั้น และแจ้งเตือนมุมขวาบน
        for (const s of x.sources) { const at = s.latest?.at; if (at && seen[s.id] && seen[s.id] !== at) fresh.push(s); if (at) seen[s.id] = at; }
        say({ d: x, on: true, ...(fresh.length && !first ? { flash: { ...now.flash, ...Object.fromEntries(fresh.map((s) => [s.id, Date.now()])) } } : {}) });
        if (!first && fresh.length) store()?.set((v: any) => ({ notes: [...fresh.map((s) => ({ id: 'lv' + Date.now().toString(36) + s.id.slice(0, 4), text: (NAME[s.app] ?? s.name) + ': ' + (s.latest.title || 'ข้อมูลใหม่เข้ามา'), page: 'Main', st: 'ok', at: Date.now() })), ...(v.notes ?? [])].slice(0, 30) }));
        first = false;
      };
    });
  };
  open(); const off = store()?.on(open); return () => { turn++; off?.(); es?.close(); say({ d: null, on: false, flash: {} }); };
}
function useLive() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((x) => x + 1); ears.add(f); if (!stop) stop = start(); f(); const t = setInterval(f, 5000); return () => { clearInterval(t); ears.delete(f); setTimeout(() => { if (!ears.size && stop) { const s = stop; stop = null; s(); } }, 0); }; }, []);
  return now;
}
const box = { display: 'flex', flexDirection: 'column' as const, gap: 14, font: `13px/1.45 ${F}`, color: '#18181B' }, head = { margin: 0, fontSize: 12, fontWeight: 600, color: '#6F727A', flex: '1 1 auto' }, cut = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const };
const Dot = ({ on }: { on: boolean }) => <span role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 10px', borderRadius: 999, background: on ? '#E9F7F0' : '#F4F4F6', color: on ? '#1B7F51' : '#6F727A', fontSize: 11, fontWeight: 600 }}><span style={{ width: 7, height: 7, borderRadius: 4, background: on ? '#1F9D63' : '#A1A1AA' }} />{on ? 'LIVE' : 'กำลังต่อ…'}</span>;
// สถานะของแอปหนึ่งตัว: มีปัญหา / ยังไม่มีข้อมูลเข้า / ปกติ
const health = (s: any): [string, string, string] => s.status === 'error' ? ['มีปัญหา', '#D93036', '#D93036'] : !s.last_at ? ['รอข้อมูล', '#8A5200', '#E8890C'] : ['ปกติ', '#1B7F51', '#1F9D63'];
const Logo = ({ s, size }: { s: any; size: number }) => LOGO[s.app] ? <img src={'/_blob/' + LOGO[s.app] + '.png'} alt="" width={size} height={size} style={{ flex: 'none', objectFit: 'contain', borderRadius: size / 4 }} /> : <span aria-hidden="true" style={{ flex: 'none', width: size, height: size, borderRadius: size / 4, background: '#18181B', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size / 2.2, fontWeight: 600 }}>{(NAME[s.app] ?? s.name ?? '?')[0]}</span>;
export function AppsBoard({ vis = 'tiles', title = 'สถานะระบบ' }: { vis?: string; title?: string }) {
  const { d, on, flash } = useLive(), src: any[] = [...(d?.sources ?? [])].sort((a, b) => Number(b.status === 'error') - Number(a.status === 'error')), bad = src.filter((s) => s.status === 'error').length, lit = (s: any) => flash[s.id] && Date.now() - flash[s.id] < 2500 ? 'lvf 2.5s ease-out' : 'none';
  // กดกล่อง = เปิดแอปนั้น · แอปที่มีปัญหาหรือไม่มีหน้าเว็บพาไปหน้า Connect
  const go = (s: any) => { const site = s.status !== 'error' && SITE[s.app]; return site ? { href: site, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'เปิด ' + s.name + ' ในแท็บใหม่ · ' + health(s)[0] } : { href: '/Connect.dc.html', 'aria-label': 'จัดการการเชื่อม ' + s.name + ' · ' + health(s)[0] }; };
  return (<section aria-label={title} style={box}>
    <style>{'@keyframes lvf{from{background:#DDF3E7}}.lv-app:hover{background:#F0EEFB!important}@media (prefers-reduced-motion:reduce){.lv-app{animation:none!important}}'}</style>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}><h2 style={head}>{title}{src.length > 0 && vis !== 'num' && <span style={{ marginLeft: 8, color: bad ? '#D93036' : '#1B7F51' }}>{bad ? 'มีปัญหา ' + bad + ' จาก ' + src.length : 'ปกติทั้ง ' + src.length + ' แอป'}</span>}</h2><Dot on={on} /><a href="/Connect.dc.html" style={{ fontSize: 12, fontWeight: 600, color: '#6E56CF' }}>+ เชื่อมแอป</a></div>
    {!d ? <span style={{ color: '#6F727A' }}>กำลังโหลดแอปที่เชื่อม…</span>
      : !src.length ? <a href="/Connect.dc.html" style={{ padding: 16, borderRadius: 14, background: '#F8F8FA', color: '#5E6068' }}>ยังไม่มีแอปที่เชื่อม · <b style={{ fontWeight: 600, color: '#6E56CF' }}>ไปเชื่อมแอปแรก</b></a>
      : vis === 'num' ? <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}><span style={{ fontSize: 40, fontWeight: 600, letterSpacing: -1.4, lineHeight: 1.1, color: bad ? '#D93036' : '#18181B' }}>{src.length - bad}/{src.length}</span><span style={{ color: '#6F727A' }}>แอปปกติ</span></div>
      : vis === 'list' ? <div style={{ display: 'flex', flexDirection: 'column' }}>{src.map((s) => { const [t, ink, dot] = health(s); return <a key={s.id} {...go(s)} className="lv-app" style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 48, padding: '6px 4px', borderTop: '1px solid #F2F2F5', color: '#18181B', animation: lit(s) }}><Logo s={s} size={24} /><span style={{ flex: 1, minWidth: 0 }}><span style={{ ...cut, display: 'block', fontWeight: 600 }}>{s.name}</span><span style={{ ...cut, display: 'block', fontSize: 12, color: s.status === 'error' ? '#D93036' : '#6F727A' }}>{s.status === 'error' ? s.last_error || 'เชื่อมต่อไม่ได้' : s.latest?.title || ago(s.last_at)}</span></span><span style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, color: ink }}><span style={{ width: 8, height: 8, borderRadius: 4, background: dot }} />{t}</span></a>; })}</div>
      : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(116px,1fr))', gap: 8 }}>{src.map((s) => { const [t, ink, dot] = health(s); return <a key={s.id} {...go(s)} title={s.status === 'error' ? s.last_error || 'เชื่อมต่อไม่ได้' : s.name + ' · อัปเดต ' + ago(s.last_at)} className="lv-app" style={{ minWidth: 0, boxSizing: 'border-box', padding: '12px 12px 10px', borderRadius: 14, background: s.status === 'error' ? '#FDF1F1' : '#F8F8FA', color: '#18181B', display: 'flex', flexDirection: 'column', gap: 8, animation: lit(s) }}><Logo s={s} size={28} /><span style={{ minWidth: 0 }}><span style={{ ...cut, display: 'block', fontWeight: 600 }}>{s.name}</span><span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: ink }}><span style={{ flex: 'none', width: 7, height: 7, borderRadius: 4, background: dot }} />{t}</span></span></a>; })}</div>}
  </section>);
}
export function LiveBoard() {
  const { d, on } = useLive(), v = store()?.get() ?? {}, running = (v.assets ?? []).filter((a: any) => a.ai === 'run').length + (d?.ai?.running ?? 0), today = (d?.sources ?? []).reduce((n: number, s: any) => n + (s.today ?? 0), 0);
  const tiles: [string, string][] = [['งาน AI วันนี้', d?.ai ? String(d.ai.today ?? 0) : '–'], ['กำลังทำอยู่', d ? String(running) : '–'], ['ข้อมูลเข้า 24 ชม.', d ? String(today) : '–']];
  return (<section aria-label="การปฏิบัติงานตอนนี้" style={box}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><h2 style={head}>การปฏิบัติงานตอนนี้</h2><Dot on={on} /></div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(88px,1fr))', gap: 8 }}>{tiles.map(([k, n]) => <div key={k} style={{ padding: '10px 12px', borderRadius: 14, background: '#F8F8FA' }}><div style={{ fontSize: 22, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{n}</div><div style={{ fontSize: 11, color: '#6F727A' }}>{k}</div></div>)}</div>
    {d?.top?.length ? <a href="/Problems.dc.html" aria-label={'ดูปัญหาทั้งหมด ' + d.bad + ' เรื่อง'} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '10px 12px', borderRadius: 14, background: '#FDF1F1', color: 'inherit' }}>{d.top.map((x: any) => <span key={x.id} style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}><span style={{ flex: 'none', width: 8, height: 8, borderRadius: 4, background: x.level === 'high' ? '#D93036' : x.level === 'mid' ? '#E8890C' : '#A1A1AA' }} /><b style={{ fontWeight: 600, flex: 'none' }}>{x.source}</b><span style={{ minWidth: 0, overflowWrap: 'anywhere', color: '#5E6068' }}>{x.text}</span></span>)}</a> : null}
    {d?.ai?.recent?.length ? <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 12, color: '#5E6068' }}>{d.ai.recent.map((r: any, i: number) => <span key={i} style={{ padding: '2px 8px', borderRadius: 999, background: r.status === 'open' ? '#F0EEFB' : r.status === 'refunded' ? '#FDECEC' : '#F4F4F6' }}>{ACT[r.action] ?? r.action} · {r.status === 'open' ? 'กำลังทำ' : r.status === 'refunded' ? 'ไม่สำเร็จ' : ago(r.at)}</span>)}</div> : null}
  </section>);
}
