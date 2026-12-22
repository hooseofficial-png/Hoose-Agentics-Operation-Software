'use client';
import { useEffect, useState } from 'react';
import { Result } from '../components/Result';
export function Library() {
  const [list, setList] = useState<any[] | null>(null), [open, setOpen] = useState<any>(null), [fix, setFix] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  const load = (id: string) => fetch('/api/outcomes/' + id).then((r) => r.json()).then(setOpen);
  useEffect(() => { fetch('/api/outcomes').then((r) => r.json()).then((l) => { setList(l); const q = new URLSearchParams(location.search).get('o'); if (q) load(q); }); }, []);
  const send = async () => { setBusy(true); setMsg(''); const r = await fetch('/api/outcomes/' + open.id, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: fix, requestId: crypto.randomUUID().replace(/-/g, '') }) }); const b = await r.json().catch(() => ({})); setBusy(false); if (!r.ok) { setMsg(b.error === 'credits' ? 'credits ไม่พอ' : b.error === 'plan' ? 'แพ็กเกจนี้แก้ผลงานไม่ได้' : 'แก้ไม่สำเร็จ'); return; } setFix(''); setMsg(b.say ?? 'แก้แล้ว'); load(open.id); fetch('/api/outcomes').then((r) => r.json()).then(setList); };
  return (<>
    <h1>Library</h1><p className="mut" style={{ margin: '0 0 20px' }}>ผลงานที่ Sandbox ส่งมอบ · บอกให้แก้ได้ เป็นรอบใหม่</p>
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', alignItems: 'start' }}>
      <section className="card" aria-label="ผลงาน"><h2>ผลงาน {list?.length ?? ''}</h2>
        {list === null ? <p className="mut">กำลังโหลด…</p> : list.length === 0 ? <p className="mut">ยังไม่มีผลงาน · ไป Sandbox แล้วใช้ /ส่งมอบ</p> : list.map((o) => <button key={o.id} onClick={() => load(o.id)} style={{ display: 'flex', width: '100%', justifyContent: 'space-between', gap: 8, padding: '10px 8px', border: 0, borderTop: '1px solid var(--line)', background: open?.id === o.id ? '#F4F4F6' : 'none', textAlign: 'left', borderRadius: 8 }}><span><span style={{ fontWeight: 500 }}>{o.name}</span>{o.client && <span className="mut"> · {o.client}</span>}</span><span className="mut">รอบ {o.round}</span></button>)}
      </section>
      {open && <section className="card" aria-label={open.name} style={{ gridColumn: 'span 2' }}>
        <Result action="deliver" data={open.rounds?.[0]?.body} />
        <div style={{ marginTop: 16 }}><label htmlFor="fx" style={{ fontWeight: 600 }}>บอกให้แก้ (5 credits)</label><textarea id="fx" className="inp" style={{ minHeight: 70, marginTop: 6 }} value={fix} onChange={(e) => setFix(e.target.value)} placeholder="เช่น หัวข้อ 2 ให้มีตัวเลขยืนยัน" /><div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 8 }}><button className="btn" disabled={busy || !fix.trim()} onClick={send}>{busy ? 'กำลังแก้…' : 'แก้เป็นรอบใหม่'}</button>{msg && <span role="status">{msg}</span>}</div></div>
        {open.rounds?.length > 1 && <details style={{ marginTop: 12 }}><summary>ประวัติ {open.rounds.length} รอบ</summary>{open.rounds.map((r: any) => <div key={r.round} className="mut">รอบ {r.round}: {r.why}</div>)}</details>}
      </section>}
    </div>
  </>);
}
