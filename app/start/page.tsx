'use client';
// เริ่มใช้งานครั้งแรก: โปรไฟล์ → ด้านงาน → บริษัท (สร้างหรือเข้าร่วม) → เชื่อมแอป → ชวนทีม
// ทุกคำตอบบันทึกที่ server ทีละขั้น ออกไปอนุญาตแอปแล้วกลับมาทำต่อได้
import '../globals.css';
import { useCallback, useEffect, useState } from 'react';
import { Shell } from '../components/Quark';
import { useSwap } from '../components/useSwap';
import { celebrate } from '../x/fx';
import { JOBS, SIZES, START_APPS } from '@/lib/onboarding';
import { wsName } from '@/lib/wsname';
import { LOGOS } from './logos';

type Step = 'profile' | 'jobs' | 'company' | 'connect' | 'invite' | 'done';
type Space = { id: string; name: string; role: 'owner' | 'edit' | 'view' };
type Me = { email: string; name: string; verified: boolean; title: string; jobs: string[]; jobOther: string; size: string | null; avatar: string | null; space: Space | null; apps: string[]; mail: boolean; invite?: string };

const call = async (url: string, method = 'GET', b?: unknown): Promise<{ ok: boolean; b: any }> => {
  const r = await fetch(url, { method, cache: 'no-store', ...(b === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }) }).catch(() => null), j = await r?.json().catch(() => null);
  if (r?.status === 401) { location.href = '/login'; await new Promise(() => {}); }
  return { ok: !!r?.ok, b: { ...j, say: j?.say ?? 'ต่อระบบไม่ได้ ลองใหม่' } };
};
// ย่อรูปเป็นสี่เหลี่ยมจัตุรัส 128px ในเครื่องก่อนส่ง
const shrink = async (f: File) => {
  const img = await createImageBitmap(f), side = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128); x.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 128, 128); img.close();
  return c.toDataURL('image/jpeg', .85);
};
const letters = (n: string) => n.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => (w.match(/[ก-ฮA-Za-z0-9]/) || [''])[0]).join('').toUpperCase();
const freshStore = () => { localStorage.removeItem('hoose-eco-v3'); localStorage.removeItem('eco-fresh'); };

export default function Start() {
  const swap = useSwap<Step>('profile'), at = swap.at;
  const [me, setMe] = useState<Me | null>(null), [loadErr, setLoadErr] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [out, setOut] = useState(false);
  const [name, setName] = useState(''), [title, setTitle] = useState(''), [photo, setPhoto] = useState(''), [picked, setPicked] = useState(false);
  const [jobs, setJobs] = useState<string[]>([]), [other, setOther] = useState('');
  const [mode, setMode] = useState<'new' | 'join'>('new'), [company, setCompany] = useState(''), [size, setSize] = useState(''), [code, setCode] = useState('');
  const [going, setGoing] = useState(''), [party, setParty] = useState(''), [copied, setCopied] = useState(false);

  const load = useCallback(async () => { const r = await call('/api/onboarding'); if (!r.ok) return null; setMe(r.b); return r.b as Me; }, []);
  const start = useCallback(async () => {
    setLoadErr(''); const q = new URLSearchParams(location.search), step = q.get('step') as Step | null, m = await load();
    if (!m) { setLoadErr('เปิดข้อมูลของคุณไม่ได้'); return; }
    if (m.invite) { location.replace('/join/' + m.invite); return; }
    if (m.space && step !== 'connect' && step !== 'invite') { location.replace('/overview'); return; }
    setName(m.name); setTitle(m.title); setPhoto(m.avatar ?? ''); setJobs(m.jobs); setOther(m.jobOther); setSize(m.size ?? '');
    if (m.space && step) swap.set(step);
    if (q.get('err')) setErr(q.get('err')!.slice(0, 200));
  }, [load]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { start(); }, [start]);
  // กดย้อนกลับจากหน้าอนุญาตของแอป เบราว์เซอร์คืนหน้าจากแคช ต้องปลดปุ่มที่ค้าง
  useEffect(() => { const back = (e: PageTransitionEvent) => { if (e.persisted) { setGoing(''); setOut(false); load(); } }; addEventListener('pageshow', back); return () => removeEventListener('pageshow', back); }, [load]);

  const space = me?.space ?? null, joining = space ? space.role !== 'owner' : mode === 'join';
  const flow: Step[] = ['profile', 'jobs', 'company', ...(space?.role === 'view' ? [] : ['connect' as Step]), ...(joining ? [] : ['invite' as Step]), 'done'];
  const i = flow.indexOf(at), total = flow.length - 1;
  const move = (n: number) => { setErr(''); setCopied(false); swap.go(flow[Math.max(0, Math.min(flow.length - 1, n))], n < i ? 'back' : 'next'); };
  const next = () => move(i + 1), back = () => move(i - 1);
  const save = async (b: unknown) => { setErr(''); setBusy(true); const r = await call('/api/onboarding', 'PATCH', b); setBusy(false); if (!r.ok) setErr(r.b.say); return r.ok; };

  // รหัสเชิญ: ใช้ของเดิมถ้ามีแล้ว จะได้ไม่เปลี่ยนสิทธิ์ที่เจ้าของตั้งไว้
  const getCode = useCallback(async () => {
    if (!space) return; setErr('');
    let r = await call('/api/members?ws=' + encodeURIComponent(space.id));
    if (r.ok && !r.b.link) r = await call('/api/members', 'PUT', { ws: space.id, role: 'edit' });
    if (r.ok && r.b.link) setParty(r.b.link.code); else setErr(r.b.say);
  }, [space?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (at === 'invite' && !party) getCode(); }, [at, party, getCode]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (busy) return;
    if (at === 'profile') { if (await save({ name, title, ...(picked ? { avatar: photo } : {}) })) next(); }
    else if (at === 'jobs') { if (await save({ jobs, jobOther: jobs.includes('อื่นๆ') ? other : '' })) next(); }
    else if (at === 'company') {
      if (space) { next(); return; }
      if (mode === 'new' && !size) { setErr('เลือกขนาดบริษัทก่อนไปต่อ'); return; }
      if (mode === 'new' && !(await save({ size }))) return;
      setErr(''); setBusy(true);
      const r = mode === 'new' ? await call('/api/start', 'POST', { name: company, kind: size === '1' ? 'ส่วนตัว' : size === '2-10' ? 'ทีม' : 'บริษัท' }) : await call('/api/party/join', 'POST', { code });
      if (!r.ok) { setBusy(false); setErr(r.b.say); return; }
      freshStore(); history.replaceState(history.state, '', '/start?step=connect');
      const m = await load(); setBusy(false);
      if (!m?.space) { location.href = '/overview'; return; }
      swap.go(m.space.role === 'view' ? 'done' : 'connect');
    } else if (at === 'done') { setOut(true); freshStore(); setTimeout(() => { location.href = '/overview'; }, 240); }
    else { if (at === 'invite' || !flow.includes('invite')) celebrate(); next(); }
  };

  const pickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setErr(''); try { setPhoto(await shrink(f)); setPicked(true); } catch { setErr('เปิดรูปนี้ไม่ได้ ลองรูป PNG หรือ JPEG'); } };
  const connect = (id: string) => { setErr(''); setGoing(id); location.href = '/api/connectors/' + id + '?from=start&ws=' + encodeURIComponent(space!.id); };
  const copy = () => navigator.clipboard.writeText(party).then(() => setCopied(true), () => setErr('คัดลอกไม่ได้ เลือกรหัสแล้วคัดลอกเอง'));

  if (!me) return (<Shell><div className="qk-form">{loadErr ? <><p role="alert" className="err">{loadErr}</p><button className="qk-main" onClick={start}>ลองใหม่</button></> : <p role="status" className="mut">กำลังเปิด…</p>}</div></Shell>);

  const apps = me.apps.filter((a) => START_APPS.includes(a));
  const lit = { you: !!name.trim(), ws: !!space || (mode === 'new' ? !!company.trim() : code.length >= 6), apps: apps.length > 0 };
  const face = photo ? { backgroundImage: `url(${photo})` } : undefined;
  const art = (<div className="qk-pic">
    <svg viewBox="0 0 100 100" fill="none" stroke="#8A8A8A" strokeWidth="1.2">
      <path pathLength={1} data-on={lit.you && lit.ws} d="M45 25H55" /><path pathLength={1} data-on={lit.ws && lit.apps} d="M76 46V54" /><path pathLength={1} data-on={lit.you && lit.apps} d="M24 46V75H55" />
    </svg>
    <div className="qk-c" data-on={lit.you} style={{ left: '3%', top: '4%' }}><span className="qk-face" style={face}>{photo ? '' : letters(name)}</span><b>{name.trim() || 'คุณ'}</b><small>{title || jobs.filter((j) => j !== 'อื่นๆ').slice(0, 2).join(' · ')}</small></div>
    <div className="qk-c" data-on={lit.ws} style={{ left: '55%', top: '4%' }}><b>{space?.name ?? (mode === 'join' ? 'ทีมของคุณ' : company.trim() || 'Workspace')}</b><small>{space ? '' : mode === 'join' ? code : SIZES.find(([k]) => k === size)?.[1]}</small></div>
    <div className="qk-c" data-on={lit.apps} style={{ left: '55%', top: '54%' }}><b>{apps.length ? apps.length + ' แอป' : 'แอปของคุณ'}</b><small>{apps.slice(0, 3).map((a) => LOGOS[a].name).join(' · ')}</small></div>
  </div>);

  const foot = (label: string, skip: boolean, off = false) => (<div className="qk-foot">
    {i > 0 && <button type="button" className="qk-ghost qk-back" onClick={back}>ย้อนกลับ</button>}
    {skip && <button type="button" className="qk-ghost" style={i > 0 ? undefined : { marginRight: 'auto', paddingLeft: 0 }} onClick={() => { if (at === 'invite') celebrate(); next(); }}>ข้าม</button>}
    <button className="qk-main" disabled={busy || off}>{busy ? 'กำลังบันทึก…' : label}</button>
  </div>);
  const head = (h: string, p: string) => <div><h1>{h}</h1><p className="qk-sub">{p}</p></div>;
  const alert = err && <span role="alert" className="err">{err}</span>;

  return (<Shell out={out} art={art} top={at === 'done' ? <a className="qk-fine" href="/logout">ออกจากระบบ</a> : undefined}
    bottom={at === 'done' ? undefined : <div className="qk-step"><div className="qk-bar" role="img" aria-label={`ขั้น ${i + 1} จาก ${total}`}>{Array.from({ length: total }, (_, n) => <i key={n} data-on={n <= i} data-now={n === i} />)}</div></div>}>
    <form {...swap.form} onSubmit={submit}>
      {at === 'profile' && <>
        {head('ตั้งค่าโปรไฟล์', 'ชื่อที่ทีมจะเห็นใน Quark')}
        <div className="qk-l"><label htmlFor="qk-name">รูปและชื่อ</label><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <label className="qk-av" style={face}><input type="file" accept="image/png,image/jpeg,image/webp" onChange={pickPhoto} aria-label="เลือกรูปโปรไฟล์" />{photo ? '' : letters(name)}<svg width="18" height="18" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="11" fill="#fff" /><path d="M11 6v10M6 11h10" stroke="#000" strokeWidth="2" /></svg></label>
          <input id="qk-name" className="qk-i" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="ชื่อ นามสกุล" /></div></div>
        <label>ตำแหน่ง<input className="qk-i" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} autoComplete="organization-title" placeholder="เช่น ผู้จัดการการตลาด" /></label>
        {alert}{foot('ต่อไป', true)}
      </>}
      {at === 'jobs' && <>
        {head('คุณทำงานด้านไหน', 'เลือกได้มากกว่าหนึ่งด้าน')}
        <div role="group" aria-label="ด้านงาน" className="qk-grid">{JOBS.map((j) => <button type="button" key={j} className="qk-opt" aria-pressed={jobs.includes(j)} onClick={() => setJobs(jobs.includes(j) ? jobs.filter((x) => x !== j) : [...jobs, j])}><span>{j}</span><i aria-hidden="true" /></button>)}</div>
        {jobs.includes('อื่นๆ') && <label>งานของคุณคืออะไร<input className="qk-i" maxLength={60} value={other} onChange={(e) => setOther(e.target.value)} placeholder="พิมพ์สั้นๆ" autoFocus /></label>}
        {alert}{foot('ต่อไป', true)}
      </>}
      {at === 'company' && (space ? <>
        {head('บริษัทของคุณ', 'คุณอยู่ใน Workspace นี้แล้ว')}
        <p className="qk-note">{wsName(space.name)}</p>{alert}{foot('ต่อไป', false)}
      </> : <>
        {head('บริษัทของคุณ', 'สร้าง Workspace ใหม่ หรือเข้าร่วมกับทีมที่ใช้ Quark อยู่แล้ว')}
        <div className="qk-tabs" role="group" aria-label="วิธีเริ่ม"><button type="button" aria-pressed={mode === 'new'} onClick={() => { setMode('new'); setErr(''); }}>สร้างใหม่</button><button type="button" aria-pressed={mode === 'join'} onClick={() => { setMode('join'); setErr(''); }}>เข้าร่วมทีม</button></div>
        {mode === 'new' ? <>
          <label>ชื่อบริษัทหรือ Workspace<input className="qk-i" required maxLength={50} value={company} onChange={(e) => setCompany(e.target.value)} autoComplete="organization" placeholder="ชื่อที่ทีมเรียกกัน" /></label>
          <div className="qk-l"><span>ขนาดบริษัท</span><div role="group" aria-label="ขนาดบริษัท" className="qk-sizes">{SIZES.map(([k, t]) => <button type="button" key={k} className="qk-opt" aria-pressed={size === k} onClick={() => { setSize(k); setErr(''); }}><span>{t}</span></button>)}</div></div>
        </> : <>
          <label>Party Code<input className="qk-i qk-code" required minLength={6} maxLength={8} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))} placeholder="K7Q2M9" /></label>
          <p className="qk-fine">ขอรหัสจากเจ้าของ Workspace ได้ที่ปุ่ม “แชร์” มุมขวาบน</p>
        </>}
        {alert}{foot(mode === 'new' ? 'สร้าง Workspace' : 'เข้าร่วม', false, mode === 'join' && code.length < 6)}
      </>)}
      {at === 'connect' && <>
        {head('เชื่อมแอปที่ใช้อยู่', 'กดเชื่อม แล้วอนุญาตที่เว็บของแอปนั้น เพิ่มหรือยกเลิกทีหลังได้ที่หน้า Connect')}
        <div className="qk-apps">{START_APPS.map((id) => { const a = LOGOS[id], on = apps.includes(id); return (<div className="qk-app" key={id}>
          <span className="qk-logo">{a.img ? <img src={a.img} alt="" /> : <svg width="18" height="18" viewBox="0 0 24 24" fill={a.fill} aria-hidden="true"><path d={a.d} /></svg>}</span>
          <span style={{ flex: 1 }}><b>{a.name}</b><small>{a.sub}</small></span>
          <button type="button" className="qk-con" aria-pressed={on} disabled={on || !!going} aria-label={(on ? 'เชื่อมแล้ว ' : 'เชื่อม ') + a.name} onClick={() => connect(id)}>{going === id ? 'กำลังเชื่อม' : on ? 'เชื่อมแล้ว' : 'เชื่อม'}</button>
        </div>); })}</div>
        {alert}{foot('ต่อไป', true)}
      </>}
      {at === 'invite' && <>
        {head('ชวนทีมมาทำงานด้วยกัน', 'ส่ง Party Code นี้ให้คนที่อยากชวน')}
        <div className="qk-l"><span>Party Code ของ {space ? wsName(space.name) : 'Workspace'}</span><div className="qk-party"><strong>{party || '········'}</strong>
          {party ? <button type="button" className="qk-con" onClick={copy}>{copied ? 'คัดลอกแล้ว' : 'คัดลอก'}</button> : err ? <button type="button" className="qk-con" onClick={getCode}>ลองใหม่</button> : <span className="qk-fine" role="status">กำลังสร้าง…</span>}</div></div>
        <p className="qk-fine">คนที่มีรหัสนี้เข้าร่วม Workspace และแก้ไขได้ทันที เปลี่ยนสิทธิ์หรือรหัสได้ที่ปุ่ม “แชร์”</p>
        {alert}{foot('เสร็จแล้ว', false)}
      </>}
      {at === 'done' && <>
        {head('พร้อมเริ่มงานแล้ว', 'เปิด Quark แล้วเลือก Agents ที่อยากให้ช่วยได้เลย')}
        {!me.verified && me.mail && <p className="qk-note">เปิดอีเมลแล้วกดยืนยัน เพื่อรับ 100 credits ฟรี</p>}
        <button className="qk-main qk-wide">เปิด Quark</button>
      </>}
    </form>
  </Shell>);
}
