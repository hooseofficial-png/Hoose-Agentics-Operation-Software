import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { all, one } from '@/lib/db';
import { Shell } from './components/Shell';
import { AgentFace } from './components/Logo';
import { AGENTS } from '@/lib/agents';
export const dynamic = 'force-dynamic';
export default async function Home() {
  const u = await currentUser(); if (!u) redirect('/login');
  const ws = await one('select name from eco_workspaces where id = $1', [u.workspace]);
  const recent = await all('select id, name, current_round as round, created_at from eco_outcomes where workspace_id = $1 order by created_at desc limit 5', [u.workspace]);
  const used = await one("select count(*)::int as n, coalesce(sum(credits) filter (where status = 'done'),0)::int as c from eco_ai_calls where account_id = $1 and at >= date_trunc('month', now())", [u.id]);
  return (<Shell user={u} page="/">
    <h1>Overview</h1><p className="mut" style={{ margin: '0 0 20px' }}>{ws?.name} · สวัสดี {u.name || u.email}</p>
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', marginBottom: 16 }}>
      <div className="card"><h2>Credits คงเหลือ</h2><div style={{ fontSize: 28, fontWeight: 600 }}>{u.plan === 'owner' ? 'ไม่จำกัด' : u.credits_left}</div><p className="mut" style={{ margin: 0 }}>เดือนนี้ใช้ไป {used?.c ?? 0} credits · {used?.n ?? 0} ครั้ง</p></div>
      <div className="card"><h2>ผลงานใน Library</h2><div style={{ fontSize: 28, fontWeight: 600 }}>{recent.length}</div><Link href="/library">เปิด Library</Link></div>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}><div><h2>เริ่มงานใหม่</h2><p className="mut" style={{ margin: 0 }}>เลือก Agents ใส่ Pool แล้วสั่งงาน</p></div><Link href="/sandbox" className="btn" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>ไป Sandbox</Link></div>
    </div>
    <div className="card" style={{ marginBottom: 16 }}><h2>รายงานจาก Chief</h2>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))' }}>{AGENTS.map((a) => <div key={a.key} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 12, border: '1px solid var(--line)', borderRadius: 16 }}><AgentFace color={a.color} /><div><div style={{ fontWeight: 600 }}>{a.name}</div><div className="mut" style={{ fontSize: 12 }}>{a.duty}</div></div></div>)}</div>
    </div>
    <div className="card"><h2>ผลงานล่าสุด</h2>{recent.length ? recent.map((o) => <Link key={o.id} href={'/library?o=' + o.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderTop: '1px solid var(--line)', color: 'var(--ink)' }}><span>{o.name}</span><span className="mut">รอบ {o.round}</span></Link>) : <p className="mut" style={{ margin: 0 }}>ยังไม่มี ลองสั่ง /ส่งมอบ ใน Sandbox</p>}</div>
  </Shell>);
}
