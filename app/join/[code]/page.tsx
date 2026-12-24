'use client';
// หน้าลิงก์เชิญ: เห็นก่อนว่าเป็น Workspace ของใครและได้สิทธิ์อะไร แล้วค่อยกดเข้าร่วม
import '../../globals.css';
import { use, useEffect, useState } from 'react';
import { AuthCard } from '../../components/AuthCard';
import { wsName } from '@/lib/wsname';
type Info = { name: string; owner: string; role: string; own: boolean; already: boolean };
export default function Join({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params), [d, setD] = useState<Info | null>(null), [st, setSt] = useState<'load' | 'login' | 'ok' | 'bad'>('load'), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { fetch('/api/party/join?code=' + encodeURIComponent(code), { cache: 'no-store' }).then(async (r) => { const j = await r.json().catch(() => ({})); if (r.status === 401) { setSt('login'); return; } if (!r.ok) { setErr(j.say ?? 'เปิดลิงก์เชิญไม่ได้ ลองใหม่'); setSt('bad'); return; } setD(j); setSt('ok'); }, () => { setErr('ต่อระบบไม่ได้ ลองใหม่'); setSt('bad'); }); }, [code]);
  // สมัครจากลิงก์เชิญยังไม่เคยใส่ชื่อ ถามก่อน สมาชิกคนอื่นจะได้รู้ว่าใคร
  const [nameless, setNameless] = useState(false), [name, setName] = useState('');
  useEffect(() => { if (st === 'ok') fetch('/api/onboarding', { cache: 'no-store' }).then((r) => r.ok ? r.json() : null).then((j) => setNameless(!!j && !j.name?.trim()), () => {}); }, [st]);
  const go = async () => {
    setErr(''); if (nameless && !name.trim()) { setErr('ใส่ชื่อของคุณก่อน'); return; } setBusy(true);
    if (nameless) { const n = await fetch('/api/onboarding', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) }).catch(() => null); if (!n?.ok) { setErr((await n?.json().catch(() => null))?.say ?? 'บันทึกชื่อไม่สำเร็จ ลองใหม่'); setBusy(false); return; } }
    const r = await fetch('/api/party/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) }).catch(() => null), j = await r?.json().catch(() => ({}));
    if (!r?.ok) { setErr(j?.say ?? 'เข้าร่วมไม่สำเร็จ ลองใหม่'); setBusy(false); return; } sessionStorage.setItem('eco-open', j.id); location.href = '/Main.dc.html';
  };
  const btn = { minHeight: 46, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' };
  return (<AuthCard sub="คำเชิญเข้า Workspace">
    {st === 'load' && <p role="status" className="mut">กำลังเปิดคำเชิญ…</p>}
    {st === 'login' && <><p style={{ margin: 0 }}>เข้าสู่ระบบหรือสมัครก่อน แล้วระบบจะพากลับมาที่คำเชิญนี้</p><a className="btn" href="/login" style={btn}>เข้าสู่ระบบ</a></>}
    {st === 'bad' && <><p role="alert" className="err" style={{ margin: 0 }}>{err}</p><a className="btn" href="/" style={btn}>ไปที่ QUARK</a></>}
    {st === 'ok' && d && <><div><h1 style={{ margin: 0, fontSize: 19, fontWeight: 600, overflowWrap: 'anywhere' }}>{wsName(d.name)}</h1><p className="mut" style={{ margin: '4px 0 0' }}>เชิญโดย {d.owner} · {d.role === 'view' ? 'ดูได้อย่างเดียว' : 'ดูและแก้ไขได้'}</p></div>
      {d.own || d.already ? <><p style={{ margin: 0 }}>{d.own ? 'นี่คือ Workspace ของคุณเอง' : 'คุณอยู่ใน Workspace นี้แล้ว'}</p><a className="btn" href="/" style={btn}>เปิด QUARK</a></>
        : <><p className="mut" style={{ margin: 0, fontSize: 12 }}>สมาชิกคนอื่นจะเห็นชื่อของคุณ และเห็นว่าคุณเปิดหน้าไหนอยู่</p>{nameless && <label>ชื่อของคุณ<input className="qk-i" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>}{err && <span role="alert" className="err">{err}</span>}<button type="button" className="btn" disabled={busy} onClick={go} style={{ minHeight: 46 }}>{busy ? 'กำลังเข้าร่วม…' : 'เข้าร่วม'}</button></>}</>}
  </AuthCard>);
}
