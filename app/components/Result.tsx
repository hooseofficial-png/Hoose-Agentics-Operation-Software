import { byKey } from '@/lib/agents';
// แสดงคำตอบของ AI ตามรูปแบบของแต่ละคำสั่ง
const L = ({ items }: { items?: string[] }) => items?.length ? <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : null;
export function Result({ action, data }: { action: string; data: any }) {
  if (!data) return null;
  if (action === 'deliver' || data.sections) return (<div className="grid" style={{ gap: 10 }}>
    <div><div style={{ fontSize: 18, fontWeight: 600 }}>{data.name}</div>{data.client && <div className="mut">ลูกค้า: {data.client}</div>}</div>
    {(data.sections ?? []).map((s: any, i: number) => <div key={i} style={{ padding: 14, border: '1px solid var(--line)', borderRadius: 14 }}><div style={{ fontWeight: 600 }}>{i + 1}. {s.title}</div><L items={s.points} />{s.who && <div className="mut" style={{ fontSize: 12, marginTop: 4 }}>โดย {byKey(s.who)?.name ?? s.who}</div>}</div>)}
    {data.missing?.length > 0 && <div><b>ข้อมูลที่ยังขาด</b><L items={data.missing} /></div>}
  </div>);
  if (action === 'team') return (<div className="grid" style={{ gap: 10 }}>
    {(data.turns ?? []).map((t: any, i: number) => <div key={i}><b>{byKey(t.agent)?.name ?? t.agent}</b>: {t.idea} {t.from && <span className="mut">({t.from})</span>}</div>)}
    <div><b>{data.title}</b><L items={data.result} /></div>{data.report && <div className="okc">{data.report}</div>}
  </div>);
  if (action === 'think') return (<div className="grid" style={{ gap: 8 }}><div>{data.say}</div>{(data.steps ?? []).map((s: any, i: number) => <div key={i}><b>{i + 1}. {s.name}</b> <span className="mut">{s.how}</span></div>)}{data.decide && <div style={{ padding: 12, borderRadius: 12, background: '#FFF4E0' }}>ต้องตัดสินใจ: {data.decide}</div>}</div>);
  if (action === 'agent') return (<div className="grid" style={{ gap: 6 }}><div style={{ fontSize: 18, fontWeight: 600 }}>{data.name}</div><div>{data.duty}</div><b>ทำได้</b><L items={data.can} /><b>ห้ามทำ</b><L items={data.limits} /><details><summary>คำสั่งหลัก</summary><p style={{ whiteSpace: 'pre-wrap' }}>{data.prompt}</p></details></div>);
  return (<div className="grid" style={{ gap: 6 }}><div style={{ whiteSpace: 'pre-wrap' }}>{data.say}</div>{(data.actions ?? []).map((a: any, i: number) => <div key={i} className="mut">เสนอ: {a.do} · {a.target} {a.text}</div>)}</div>);
}
