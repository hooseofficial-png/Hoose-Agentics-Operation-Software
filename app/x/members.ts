// สมาชิกจริงของ Workspace ที่เปิดอยู่: บอก server ทุก 15 วินาทีว่าอยู่หน้าไหน และรับรายชื่อ สถานะ สิทธิ์ และลิงก์เชิญ
import { toast } from './fx';
import { same } from '@/lib/merge';
export type Member = { id: string; name: string; role: 'owner' | 'edit' | 'view'; online: boolean; page: string };
type Team = { ws: string; id: string; role: Member['role']; members: Member[]; link?: { code: string; role: 'edit' | 'view' } | null };
const HUES = ['#1F9D63', '#B26A00', '#2F6FDE', '#A3357A', '#4B7A8C', '#8A5A2B'], ROLE = { owner: 'เจ้าของ', edit: 'แก้ไขได้', view: 'ดูอย่างเดียว' };
export function members(page: string, store: () => any) {
  const w = window as any; if (w.__ecoTeam) return; let now: Team | null = null, busy = false, again = false;
  const cur = () => store()?.cur() as string, tell = () => dispatchEvent(new Event('eco-team'));
  // สีคงที่ตามคน · รายชื่อใน Workspace มาจาก server เท่านั้น ใช้เลือกผู้รับผิดชอบ Process
  const hue = (id: string) => id === 'me' ? '#6E56CF' : HUES[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % HUES.length];
  const put = (ws: string, t: Omit<Team, 'ws'>) => {
    now = { ...t, ws }; tell(); if (t.role === 'view' || ws !== cur()) return;
    const old = store().get().members ?? [], solo = t.members.length === 1, list = t.members.map((m) => ({ id: m.id, name: m.id === 'me' && solo ? 'คุณ' : m.name, role: ROLE[m.role], c: hue(m.id) }));
    if (!same(old, list)) store().set(() => ({ members: list }));
  };
  const call = async (method: string, b?: any, q = '') => {
    const ws = cur(), r = await fetch('/api/members' + (q ? '?ws=' + encodeURIComponent(ws) + q : ''), { method, ...(b ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ws, ...b }) } : {}) }).catch(() => null), j = await r?.json().catch(() => ({}));
    if (!r?.ok) return { ok: false, say: j?.say ?? 'ต่อระบบไม่ได้ ลองใหม่อีกครั้ง' }; if (j.members) put(ws, j); return { ok: true, ...j };
  };
  const beat = async () => { if (document.hidden || !cur()) return; if (busy) { again = true; return; } busy = true; await call('POST', { page }); busy = false; if (again) { again = false; beat(); } };
  const act = async (p: Promise<any>, done?: string) => { const r = await p; if (!r.ok) toast(r.say, 'bad'); else if (done) toast(done); return r; };
  w.__ecoTeam = {
    get: () => now && now.ws === cur() ? now : null, hue, ROLE,
    me: () => { const t = w.__ecoTeam.get(); return t?.members.find((m: Member) => m.id === t.id)?.name ?? ''; },
    here: () => (w.__ecoTeam.get()?.members ?? []).filter((m: Member) => m.online && m.page === page),
    link: (role: string, fresh = false) => act(call('PUT', { role, fresh }), fresh ? 'ออกลิงก์ใหม่แล้ว ลิงก์เดิมใช้ไม่ได้' : undefined),
    role: (member: string, role: string) => act(call('PATCH', { member, role })),
    out: async (m: Member) => { const me = m.id === now?.id; if (!confirm(me ? 'ออกจาก Workspace นี้?' : 'เอา ' + m.name + ' ออกจาก Workspace นี้? ลิงก์เชิญเดิมจะใช้ไม่ได้')) return; if (me) await w.__ecoFlush?.(); const r = await act(call('DELETE', undefined, '&member=' + m.id)); if (r.left) location.reload(); },
  };
  let ws = cur(); store().on(() => { if (cur() !== ws) { ws = cur(); tell(); setTimeout(beat, 300); } });
  // Workspace ใหม่ต้องถึง server ก่อน จึงรอการบันทึกครั้งแรก
  setTimeout(beat, 900); setInterval(beat, 15_000); document.addEventListener('visibilitychange', beat);
}
