'use client';
// หน้า Connect ของจริง: Connectors แบบกด "+" (lib/mcp.ts), เชื่อม Claude และรับ Webhook (LINE OA, n8n, ระบบอื่น)
import { useCallback, useEffect, useState } from 'react';
import { celebrate, toast } from './fx';
import { Signups } from './Signups';
import { Invites } from './Invites';
import { OwnerKeys } from './OwnerKeys';
import { ownerCall } from './ownerkey';
const B = (id: string) => '/_blob/' + id + '.png';
type App = { id: string; name: string; sub: string; how: 'mcp' | 'oauth' | 'key' | 'webhook' | 'claude'; logo?: string; hook?: boolean };
const GROUPS: [string, App[]][] = [
  ['Connectors', [
    { id: 'notion', name: 'Notion', sub: 'เอกสารและฐานข้อมูล', how: 'mcp' },
    { id: 'clickup', name: 'ClickUp', sub: 'งาน · กำหนดส่ง', how: 'mcp', hook: true, logo: '1fdc828e496dd93c23923c8436cffca1' },
    { id: 'linear', name: 'Linear', sub: 'Issue · โปรเจกต์', how: 'mcp' },
    { id: 'canva', name: 'Canva', sub: 'ดีไซน์', how: 'mcp', logo: '5fba21e88ced316567079fa98dc86934' },
    { id: 'supabase', name: 'Supabase', sub: 'ฐานข้อมูล · โปรเจกต์', how: 'mcp', logo: '20aabc03c70975ab37604c6a4c287f07' },
    { id: 'neon', name: 'Neon', sub: 'Postgres', how: 'mcp' },
    { id: 'sentry', name: 'Sentry', sub: 'Error ของแอป', how: 'mcp' },
    { id: 'stripe', name: 'Stripe', sub: 'การชำระเงิน', how: 'mcp' },
    { id: 'gmail', name: 'Gmail', sub: 'Subscription จากอีเมล · หลายบัญชีได้', how: 'oauth' }]],
  ['เร็วๆ นี้', [
    { id: 'github', name: 'GitHub', sub: 'Repo · PR', how: 'oauth', hook: true, logo: '89c211fcaa5fe257b45b32e684ffab92' },
    { id: 'vercel', name: 'Vercel', sub: 'Deploy · เครดิต AI', how: 'oauth', logo: '44c46d91f0a597841f86a9814f916d68' },
    { id: 'google', name: 'Google Workspace', sub: 'Drive · Calendar', how: 'oauth', logo: '497653ca12f4af7afdb73de23f6c4430' },
    { id: 'calendly', name: 'Calendly', sub: 'นัดหมาย', how: 'oauth', hook: true, logo: 'c77aa83911974a833fef1e3ab110531e' },
    { id: 'contabo', name: 'Contabo', sub: 'VPS · บิล', how: 'key', logo: 'b643f0cdf90453c755c7244d8e012fb7' },
    { id: 'godaddy', name: 'GoDaddy', sub: 'โดเมน · วันหมดอายุ', how: 'key', logo: 'efb4a80ba396976944d0102439a92594' },
    { id: 'higgsfield', name: 'Higgsfield', sub: 'วิดีโอ AI', how: 'key', logo: '0c91ca2766a10b2d10af25b9808fddb9' }]],
  ['AI และ Webhook', [
    { id: 'claude', name: 'Claude', sub: 'สมองของ Agents ทั้งหมด', how: 'claude', logo: 'dcae39ec2ed9ad162448c91dc351eb1c' },
    { id: 'line', name: 'LINE OA', sub: 'ข้อความ · โควตา', how: 'webhook', logo: '345824bfee6085691be586760c0c5811' },
    { id: 'n8n', name: 'n8n', sub: 'Automation', how: 'webhook', logo: 'f589c9f62d1e8bcd9dc62c8014da8885' }]],
];
const MCP_IDS = new Set(GROUPS.flatMap(([, l]) => l.filter((a) => a.how === 'mcp').map((a) => a.id)));
const F = "Inter,'Noto Sans Thai',system-ui,sans-serif";
export const LOGO: Record<string, string> = Object.fromEntries(GROUPS.flatMap(([, l]) => l.filter((a) => a.logo).map((a) => [a.id, a.logo!])));
export const NAME: Record<string, string> = Object.fromEntries(GROUPS.flatMap(([, l]) => l.map((a) => [a.id, a.name])));
const card: React.CSSProperties = { border: '1px solid #ECECF0', borderRadius: 20, background: '#fff', boxShadow: '0 1px 2px rgba(16,16,24,.04)' };
const btn: React.CSSProperties = { minHeight: 36, padding: '0 14px', borderRadius: 999, border: 0, background: '#18181B', color: '#fff', font: `500 13px ${F}`, cursor: 'pointer' };
const btn2: React.CSSProperties = { ...btn, background: '#fff', color: '#18181B', border: '1px solid #E1E1E6' };
const ago = (t?: string) => { if (!t) return 'ยังไม่มีข้อมูลเข้า'; const m = Math.round((Date.now() - new Date(t).getTime()) / 60000); return m < 1 ? 'เมื่อกี้' : m < 60 ? m + ' นาทีก่อน' : m < 1440 ? Math.round(m / 60) + ' ชม.ก่อน' : Math.round(m / 1440) + ' วันก่อน'; };
const store = () => (window as any).__hooseEco4;
// ใส่ข้อมูลที่เชื่อมไว้ลงใน "ไฟล์และข้อมูล" ของ Workspace ให้ลากเข้า Pool ได้
function toPool(list: any[]) {
  const st = store(); if (!st) return;
  st.set((v: any) => { const keep = (v.sources ?? []).filter((x: any) => !String(x.id).startsWith('cx')); const add = list.filter((s) => s.latest).map((s) => ({ id: 'cx' + s.id.slice(0, 8), kind: 'link', name: s.name, info: (s.kind === 'webhook' ? 'Webhook' : s.kind === 'oauth' ? 'เชื่อมแล้ว' : 'ลิงก์') + ' · ' + ago(s.last_at), text: String(s.latest.body ?? '').slice(0, 20000), at: Date.now() })); return { sources: [...add, ...keep] }; });
}
export function Connect() {
  const [ws, setWs] = useState(''), [list, setList] = useState<any[] | null>(null), [ai, setAi] = useState<any>(null), [busy, setBusy] = useState(''), [open, setOpen] = useState(''), [oa, setOa] = useState<any>(null), [alt, setAlt] = useState(''), [find, setFind] = useState('');
  const load = useCallback(async (w: string) => { await (window as any).__ecoFlush?.(); const r = await fetch('/api/sources?ws=' + encodeURIComponent(w), { cache: 'no-store' }); if (r.ok) { const l = await r.json(); setList(l); toPool(l); return l; } return []; }, []);
  useEffect(() => { const w = store()?.cur?.() ?? 'home'; setWs(w); const q = new URLSearchParams(location.search); if (q.get('ok')) { celebrate(); toast('เชื่อมสำเร็จ'); } if (q.get('err')) toast(q.get('err')!, 'bad'); if (q.get('ok') || q.get('err')) history.replaceState(null, '', location.pathname); fetch('/api/oauth', { cache: 'no-store' }).then((r) => r.ok ? r.json() : null).then((o) => { setOa(o); if (o && !o.owner) return setAi({ notOwner: true }); return fetch('/api/admin/ai', { cache: 'no-store' }).then((r) => r.ok ? r.json() : { notOwner: r.status === 403 }).then(setAi); }); load(w).then((l: any[]) => { for (const s of l.filter((x) => x.kind === 'oauth' && (!x.last_at || Date.now() - new Date(x.last_at).getTime() > 3600_000))) fetch('/api/sources/' + s.id, { method: 'POST' }).then(() => load(w)); }); const t = setInterval(() => load(w), 15000); return () => clearInterval(t); }, [load]);
  const post = async (u: string, b?: unknown, method = 'POST') => { const r = await fetch(u, { method, headers: { 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); return { ok: r.ok, b: await r.json().catch(() => ({})) }; };
  const connect = (id: string) => { setBusy(id); location.href = '/api/connectors/' + id + '?ws=' + encodeURIComponent(ws); };
  const hook = async (a: App) => { setBusy(a.id); const { ok, b } = await post('/api/sources', { ws, kind: 'webhook', app: a.id, name: a.name }); setBusy(''); if (!ok) return toast(b.say ?? b.error ?? 'เชื่อมไม่สำเร็จ', 'bad'); setOpen(b.id); await load(ws); toast('สร้างปลายทาง ' + a.name + ' แล้ว · คัดลอก URL ไปวางในระบบนั้น'); };
  const again = async (s: any) => { setBusy(s.id); const { ok, b } = await post('/api/sources/' + s.id); setBusy(''); if (!ok) return toast(b.say ?? b.error ?? 'อ่านไม่ได้', 'bad'); await load(ws); toast('อัปเดต ' + s.name + ' แล้ว'); };
  const access = async (s: any, v: string) => { setBusy(s.id); const { ok, b } = await post('/api/sources/' + s.id, { access: v }, 'PATCH'); setBusy(''); if (!ok) return toast(b.say ?? 'เปลี่ยนสิทธิ์ไม่สำเร็จ', 'bad'); setList((l) => l && l.map((x) => x.id === s.id ? { ...x, access: v } : x)); };
  const drop = async (s: any) => { if (!confirm('ยกเลิกการเชื่อม ' + s.name + '? ข้อมูลที่รับมาจะหายด้วย')) return; const { ok, b } = await post('/api/sources/' + s.id, undefined, 'DELETE'); await load(ws); if (!ok) return toast(b.say ?? 'ยกเลิกการเชื่อมไม่สำเร็จ ลองใหม่อีกครั้ง', 'bad'); if (b.revoked === false) toast('ลบแล้ว แต่ถอนสิทธิ์ที่ ' + s.name + ' ให้ไม่ได้ · เข้าไปถอนในหน้าตั้งค่าบัญชีของแอปนั้น', 'bad'); };
  const aiToggle = async (on: boolean) => { const w = await ownerCall('/api/admin/ai', 'POST', { enabled: on }); if (!w.ok) return toast(w.b.say ?? 'เปลี่ยนไม่สำเร็จ ลองใหม่อีกครั้ง', 'bad'); const r = await fetch('/api/admin/ai', { cache: 'no-store' }); setAi(await r.json()); if (on) { celebrate(); toast('เปิด AI แล้ว Agents ใช้ Claude จริง'); } };
  const of = (id: string) => (list ?? []).filter((s) => s.app === id);
  const claudeOk = ai?.health?.key && ai?.settings?.enabled, n = (list ?? []).length + (claudeOk ? 1 : 0);
  const base = location.origin;
  return (<main style={{ maxWidth: 1280, margin: '0 auto', padding: '36px 32px 132px', display: 'flex', flexDirection: 'column', gap: 28, color: '#18181B', font: `13px/1.45 ${F}` }}>
    <section style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}><div style={{ flex: '1 1 300px' }}><h1 style={{ margin: 0, fontSize: 30, fontWeight: 600, letterSpacing: '-.7px' }}>Connect</h1><p style={{ margin: '6px 0 0', color: '#6F727A' }}>เชื่อมแล้ว {n} แหล่ง · กด + แล้วอนุญาตที่หน้าของแอปนั้น</p></div></section>
    {of('link').length > 0 && <section aria-label="ลิงก์ที่เชื่อมไว้เดิม" style={{ ...card, padding: 24, display: 'flex', flexDirection: 'column', gap: 4 }}>
      <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>ลิงก์ที่เชื่อมไว้เดิม</h2>
      {of('link').map((s) => <Row key={s.id} s={s} busy={busy === s.id} onAgain={() => again(s)} onDrop={() => drop(s)} />)}
    </section>}
    <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="ค้นหาแอป" aria-label="ค้นหาแอป" style={{ minHeight: 44, padding: '0 14px', border: '1px solid #E1E1E6', borderRadius: 12, background: '#fff', font: `16px ${F}` }} />
    {GROUPS.map(([g, list]) => [g, list.filter((a) => (a.name + ' ' + a.sub).toLowerCase().includes(find.trim().toLowerCase()))] as const).filter(([, apps]) => apps.length).map(([g, apps]) => <section key={g} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{g} <span style={{ color: '#8A8D96', fontWeight: 400 }}>{apps.length}</span></h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(280px,1fr))', gap: 12 }}>
        {apps.map((a) => { const mine = of(a.id), on = a.how === 'claude' ? claudeOk : mine.some((s) => s.status !== 'error'), add = a.how === 'mcp' && !mine.some((s) => s.kind === 'oauth'); return (
          <div key={a.id} style={{ ...card, padding: 16, display: 'flex', flexDirection: 'column', gap: 10, borderColor: on ? '#BFE6D1' : '#ECECF0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>{a.logo ? <img src={B(a.logo)} alt="" width={32} height={32} style={{ objectFit: 'contain', borderRadius: 8 }} /> : <span style={{ width: 32, height: 32, borderRadius: 8, background: '#18181B', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600 }}>{a.name[0]}</span>}
              <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: 'block', fontWeight: 600 }}>{a.name}</span><span style={{ fontSize: 12, color: '#6F727A' }}>{a.sub}</span></span>
              {add ? <button aria-label={'เชื่อม ' + a.name} title={'เชื่อม ' + a.name} onClick={() => connect(a.id)} disabled={!ws || busy === a.id} style={{ ...btn, width: 44, minHeight: 44, padding: 0, fontSize: 22, lineHeight: 1, flex: 'none' }}>{busy === a.id ? '…' : '+'}</button> : <span style={{ fontSize: 11, padding: '3px 8px', borderRadius: 999, background: on ? '#E9F7F0' : '#F4F4F6', color: on ? '#1B7F51' : '#5E6068', fontWeight: 500, whiteSpace: 'nowrap' }}>{on ? 'เชื่อมแล้ว' : a.how === 'mcp' ? 'ต้องเชื่อมใหม่' : a.how === 'webhook' ? 'Webhook' : a.how === 'claude' ? 'API key' : oa?.apps?.[a.id]?.ready ? 'กดเชื่อมได้' : 'เร็วๆ นี้'}</span>}</div>
            {a.how === 'mcp' && <Plugged a={a} mine={mine.filter((s) => s.kind === 'oauth')} busy={busy} onAgain={again} onDrop={drop} onAdd={() => connect(a.id)} onAccess={access} />}
            {a.how === 'claude' && (ai?.notOwner ? <span style={{ fontSize: 12, color: '#6F727A' }}>ใช้ Claude ผ่านระบบของ QUARK · หัก credits ตามงาน</span> : ai ? <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ fontSize: 12, color: ai.health?.key ? '#1B7F51' : '#D93036' }}>{ai.health?.key ? 'API key ใช้ได้ · ใช้ไปเดือนนี้ $' + Number(ai.spentUsd).toFixed(3) + ' จากเพดาน $' + ai.settings?.month_cap_usd : 'ยังไม่พบ API key ที่ใช้ได้ · ใส่ ANTHROPIC_API_KEY ใน Vercel'}</span>
              <div style={{ display: 'flex', gap: 8 }}>{ai.settings?.enabled ? <button style={btn2} onClick={() => aiToggle(false)}>ปิด AI</button> : <button style={btn} disabled={!ai.health?.key} onClick={() => aiToggle(true)}>เปิด AI</button>}</div></div> : <span style={{ fontSize: 12, color: '#6F727A' }}>กำลังตรวจ…</span>)}
            {a.how === 'webhook' && <>{mine.map((s) => <Hook key={s.id} s={s} base={base} open={open === s.id} onOpen={() => setOpen(open === s.id ? '' : s.id)} onDrop={() => drop(s)} />)}<button style={mine.length ? btn2 : btn} disabled={busy === a.id} onClick={() => hook(a)}>{mine.length ? '+ เพิ่มอีกปลายทาง' : 'Connect'}</button></>}
            {a.how === 'oauth' && <Auth a={a} cfg={oa?.apps?.[a.id]} mine={mine.filter((s) => s.kind === 'oauth')} ws={ws} busy={busy} onAgain={again} onDrop={drop} />}
            {a.hook && (alt === a.id || mine.some((s) => s.kind === 'webhook') ? <>{mine.filter((s) => s.kind === 'webhook').map((s) => <Hook key={s.id} s={s} base={base} open={open === s.id} onOpen={() => setOpen(open === s.id ? '' : s.id)} onDrop={() => drop(s)} />)}<button style={btn2} disabled={busy === a.id} onClick={() => hook(a)}>{mine.some((s) => s.kind === 'webhook') ? '+ เพิ่มอีกปลายทาง Webhook' : 'สร้างปลายทาง Webhook'}</button></> : <button style={{ all: 'unset', cursor: 'pointer', fontSize: 12, color: '#6E56CF' }} onClick={() => setAlt(a.id)}>หรือรับข้อมูลผ่าน Webhook</button>)}
            {a.how === 'key' && <span style={{ fontSize: 12, color: '#6F727A' }}>ต้องใช้ API key · ยังไม่เปิดให้เชื่อม</span>}
          </div>); })}
      </div></section>)}
    {ai && !ai.notOwner && <><OwnerKeys /><Invites /><Signups /></>}
    {oa && Object.entries(oa.apps ?? {}).some(([k, x]: [string, any]) => x.callback && !x.ready && !MCP_IDS.has(k)) && <Setup apps={oa.apps} />}
  </main>);
}
function Row({ s, busy, onAgain, onDrop }: { s: any; busy: boolean; onAgain: () => void; onDrop: () => void }) {
  return <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: '1px solid #F0F0F3', flexWrap: 'wrap' }}><span style={{ width: 8, height: 8, borderRadius: 4, background: s.status === 'error' ? '#D93036' : '#1F9D63', flex: 'none' }} /><span style={{ flex: '1 1 240px', minWidth: 0 }}><span style={{ display: 'block', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span><span style={{ fontSize: 12, color: '#6F727A', overflowWrap: 'anywhere' }}>{s.url} · {s.status === 'error' ? s.last_error : 'อัปเดต ' + ago(s.last_at)}</span></span><button style={btn2} disabled={busy} onClick={onAgain}>{busy ? 'กำลังอ่าน…' : 'อัปเดต'}</button><button style={{ ...btn2, color: '#D93036' }} onClick={onDrop}>ยกเลิก</button></div>;
}
function Hook({ s, base, open, onOpen, onDrop }: { s: any; base: string; open: boolean; onOpen: () => void; onDrop: () => void }) {
  const url = base + '/api/hook/' + s.token, [copied, setCopied] = useState(false);
  return <div style={{ padding: 10, borderRadius: 12, background: '#FAFAFB', display: 'flex', flexDirection: 'column', gap: 6 }}>
    <button onClick={onOpen} style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: s.last_at ? '#1F9D63' : '#E8890C' }} /><span style={{ flex: 1, fontWeight: 500 }}>{s.name}</span><span style={{ fontSize: 12, color: '#6F727A' }}>{s.items ? s.items + ' รายการ · ' : ''}{ago(s.last_at)}</span></button>
    {open && <><div style={{ display: 'flex', gap: 6 }}><input readOnly value={url} aria-label="URL Webhook" style={{ flex: 1, minWidth: 0, minHeight: 34, padding: '0 10px', border: '1px solid #E1E1E6', borderRadius: 10, font: `12px ui-monospace,Menlo,monospace`, color: '#5E6068' }} /><button style={btn2} onClick={() => { navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'คัดลอกแล้ว' : 'คัดลอก'}</button></div>
      <span style={{ fontSize: 12, color: '#6F727A' }}>วาง URL นี้ในช่อง Webhook ของระบบนั้น แล้วส่งข้อมูลด้วย POST (JSON หรือข้อความ) · URL นี้คือกุญแจ อย่าแชร์ต่อ</span>
      {s.latest && <details><summary style={{ cursor: 'pointer', fontSize: 12 }}>ข้อมูลล่าสุด: {s.latest.title}</summary><pre style={{ margin: '6px 0 0', maxHeight: 160, overflow: 'auto', fontSize: 11, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{String(s.latest.body).slice(0, 2000)}</pre></details>}
      <button style={{ ...btn2, color: '#D93036', alignSelf: 'flex-start' }} onClick={onDrop}>ยกเลิกการเชื่อม</button></>}
  </div>;
}
function Auth({ a, cfg, mine, ws, busy, onAgain, onDrop }: { a: App; cfg: any; mine: any[]; ws: string; busy: string; onAgain: (s: any) => void; onDrop: (s: any) => void }) {
  const go = () => { location.href = '/api/oauth/' + a.id + '?ws=' + encodeURIComponent(ws); };
  return <>
    {mine.map((s) => <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: 10, borderRadius: 12, background: '#FAFAFB' }}><span style={{ width: 8, height: 8, borderRadius: 4, background: s.status === 'error' ? '#D93036' : '#1F9D63', flex: 'none' }} /><span style={{ flex: '1 1 140px', minWidth: 0 }}><span style={{ display: 'block', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span><span style={{ fontSize: 12, color: s.status === 'error' ? '#D93036' : '#6F727A' }}>{s.status === 'error' ? s.last_error : 'อัปเดต ' + ago(s.last_at)}</span></span><button style={btn2} disabled={busy === s.id} onClick={() => onAgain(s)}>{busy === s.id ? 'กำลังดึง…' : 'อัปเดต'}</button><button style={{ ...btn2, color: '#D93036' }} onClick={() => onDrop(s)}>ยกเลิก</button></div>)}
    {cfg?.ready ? <button style={mine.length ? btn2 : btn} onClick={go}>{mine.length ? '+ Authorize อีกบัญชี' : 'Authorize ' + a.name}</button>
      : !mine.length && <button style={{ ...btn, background: '#F4F4F6', color: '#8A8D96', cursor: 'default' }} disabled>{cfg ? 'เร็วๆ นี้' : 'กำลังตรวจ…'}</button>}
  </>;
}
// Connector ที่เชื่อมแล้ว: สถานะจริงจากการคุยกับผู้ให้บริการครั้งล่าสุด
// สิทธิ์ของผู้ช่วยกลางในแอปนี้ · Edit ยังต้องกดอนุมัติทีละเรื่อง · แอปเรื่องเงินอ่านได้อย่างเดียว
function Access({ s, name, busy, onPick }: { s: any; name: string; busy: boolean; onPick: (v: string) => void }) {
  const now = s.access ?? 'view';
  return <span style={{ flexBasis: '100%', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12, color: '#5E6068' }}>
    <span style={{ flex: '1 1 110px' }}>สิทธิ์ของผู้ช่วยกลาง</span>
    {s.app === 'stripe' ? <span>View เท่านั้น</span> : <span role="group" aria-label={'สิทธิ์ของผู้ช่วยกลางใน ' + name} style={{ display: 'flex', gap: 2, padding: 3, borderRadius: 12, background: '#F0F0F3' }}>
      {[['view', 'View'], ['edit', 'Edit']].map(([k, t]) => <button key={k} aria-pressed={now === k} disabled={busy} onClick={() => now !== k && onPick(k)} style={{ minHeight: 34, padding: '0 14px', border: 0, borderRadius: 9, background: now === k ? '#fff' : 'transparent', color: '#18181B', font: 'inherit', fontWeight: 500, cursor: 'pointer' }}>{t}</button>)}
    </span>}
  </span>;
}

function Plugged({ a, mine, busy, onAgain, onDrop, onAdd, onAccess }: { a: App; mine: any[]; busy: string; onAgain: (s: any) => void; onDrop: (s: any) => void; onAdd: () => void; onAccess: (s: any, v: string) => void }) {
  return <>
    {mine.map((s) => <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: 10, borderRadius: 12, background: '#FAFAFB' }}><span style={{ width: 8, height: 8, borderRadius: 4, background: s.status === 'error' ? '#D93036' : '#1F9D63', flex: 'none' }} /><span style={{ flex: '1 1 140px', minWidth: 0 }}><span style={{ display: 'block', fontWeight: 500 }}>{s.status === 'error' ? 'เชื่อมไม่ได้' : (s.tools ?? 0) + ' เครื่องมือพร้อมใช้'}</span><span style={{ fontSize: 12, color: s.status === 'error' ? '#D93036' : '#6F727A', overflowWrap: 'anywhere' }}>{s.status === 'error' ? s.last_error : 'ตรวจ ' + ago(s.last_at)}</span></span><button style={btn2} disabled={busy === s.id} onClick={() => onAgain(s)}>{busy === s.id ? 'กำลังตรวจ…' : 'ตรวจ'}</button><button style={{ ...btn2, color: '#D93036' }} onClick={() => onDrop(s)}>ยกเลิก</button><Access s={s} name={a.name} busy={busy === s.id} onPick={(v) => onAccess(s, v)} /></div>)}
    {mine.some((s) => s.status === 'error') && <button style={btn} onClick={onAdd}>เชื่อม {a.name} ใหม่</button>}
  </>;
}
// เห็นเฉพาะเจ้าของ: เปิดปุ่ม Authorize ให้ลูกค้ากดได้ ทำครั้งเดียวต่อแอป
function Setup({ apps }: { apps: Record<string, any> }) {
  const [copied, setCopied] = useState(''), list = Object.entries(apps).filter(([k, x]) => x.callback && !x.ready && !MCP_IDS.has(k));
  return <details style={{ ...card, padding: 20 }}><summary style={{ cursor: 'pointer', fontWeight: 600 }}>สำหรับเจ้าของระบบ: เปิดปุ่ม Authorize ({list.length} แอปยังไม่เปิด)</summary>
    <p style={{ margin: '10px 0', color: '#5E6068' }}>ปุ่มเชื่อมใน Claude กดได้ทันที เพราะ Anthropic ลงทะเบียนแอปกับแต่ละเจ้าไว้แล้ว QUARK ก็ต้องลงทะเบียนแบบนั้นครั้งเดียวต่อแอป หลังจากนั้นลูกค้าทุกคนแค่กด Authorize โดยไม่ต้องตั้งค่าอะไร · ส่วนนี้ลูกค้าไม่เห็น</p>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{list.map(([k, x]) => <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: 10, borderRadius: 12, background: '#FAFAFB' }}>
      <span style={{ width: 110, fontWeight: 600 }}>{NAME[k] ?? k}</span><a href={x.console} target="_blank" rel="noreferrer" style={{ color: '#6E56CF' }}>สร้างแอป</a>
      <input readOnly value={x.callback} aria-label={'Callback URL ' + k} style={{ flex: '1 1 260px', minWidth: 0, minHeight: 30, padding: '0 8px', border: '1px solid #E1E1E6', borderRadius: 8, font: '11px ui-monospace,Menlo,monospace' }} />
      <button style={{ ...btn2, minHeight: 30 }} onClick={() => { navigator.clipboard.writeText(x.callback); setCopied(k); setTimeout(() => setCopied(''), 1500); }}>{copied === k ? 'คัดลอกแล้ว' : 'คัดลอก Callback'}</button>
      <code style={{ fontSize: 11, color: '#5E6068' }}>{x.env}</code>{x.login && <span style={{ flexBasis: '100%', fontSize: 12, color: '#5E6068' }}>ใส่ Redirect URI เพิ่มอีกอัน (ใช้ Login ด้วย Google): <code>{x.login}</code></span>}</div>)}</div></details>;
}
