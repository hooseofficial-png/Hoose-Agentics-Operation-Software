'use client';
// หน้าแอปจริงที่ใช้หน้าตาและการทำงานเดียวกับต้นแบบ · ข้อมูลเก็บที่ server ของบัญชีนี้ ไม่ใช่แค่ในเบราว์เซอร์
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { prepare, component, setOwner } from './runtime';
import { bootSync, joinParty } from './sync';
import { members } from './members';
import { installReal } from './real';
import { celebrate, toast } from './fx';
import { Connect } from './Connect';
import { LiveBoard } from './Live';
import { SubsBoard } from './Subs';
import { VerifyBar } from './Verify';
// งานเสร็จ → 🎉 ฉลองเล็กๆ: ของใหม่เข้า Library, AI เขียนเสร็จ, ทีมส่งผลงาน, Workspace ใหม่, Process ใหม่, ตั้งรหัสยาม, ข้อมูลลูกค้าครบ
function watch() {
  const st = (window as any).__hooseEco4; if (!st || (window as any).__ecoWatch) return; (window as any).__ecoWatch = true;
  const sig = () => { const v = st.get(); return { cur: st.cur(), ws: st.list().length, n: v.assets.length, run: v.assets.filter((a: any) => a.ai === 'run').length, outs: (v.outs ?? []).length, flows: Object.keys(v.flows ?? {}).length, teams: Object.keys(v.teams ?? {}).length, lock: v.lock?.at ?? 0, done: new Set(v.assets.filter((a: any) => a.ai === 'done').map((a: any) => a.id)) }; };
  let p = sig();
  st.on(() => { const q = sig(); if (q.cur !== p.cur) { p = q; return; } let why = '';
    if (q.ws > p.ws) why = 'สร้าง Workspace ใหม่แล้ว'; else if ([...q.done].some((id) => !p.done.has(id))) why = 'Claude ทำเสร็จแล้ว'; else if (q.n > p.n) why = q.run > p.run ? '' : 'บันทึกลง Library แล้ว'; else if (q.outs > p.outs) why = 'ทีมส่งผลงานแล้ว'; else if (q.flows > p.flows) why = 'สร้าง Process ใหม่แล้ว'; else if (q.teams > p.teams) why = 'ตั้งทีมใหม่แล้ว'; else if (q.lock > p.lock) why = 'ตั้ง Passcode ยามแล้ว';
    p = q; if (why) { celebrate(); if (why !== 'Claude ทำเสร็จแล้ว') toast('🎉 ' + why); } });
}
// เข้าแอปครั้งแรก: Agentics ทักผ่านกระดิ่งมุมขวาบน · ทุกครั้งที่เปิดแอปใหม่ แจ้งถ้ามีเรื่องรอ
function hello(uid: string) {
  const st = (window as any).__hooseEco4; if (!st || sessionStorage.getItem('eco-hi')) return; sessionStorage.setItem('eco-hi', '1');
  const k = 'eco-hello-' + uid, firstTime = !localStorage.getItem(k), id = () => 'hi' + Math.random().toString(36).slice(2, 10);
  const say = (text: string, page: string, ms: number) => setTimeout(() => st.set((v: any) => ({ notes: [{ id: id(), text, page, st: 'ok', at: Date.now() }, ...(v.notes ?? [])].slice(0, 30) })), ms);
  if (firstTime) { localStorage.setItem(k, '1'); say('Agentics: ยินดีต้อนรับ พวกเราพร้อมทำงานแล้ว', 'Main', 1500); say('Agentics: เริ่มจากเปิด Agents ที่ต้องใช้ในหน้า Agents แท็บ Inactive', 'Data', 6500); say('Agentics: เชื่อมแอปที่ใช้อยู่ในหน้า Connect ข้อมูลจะเข้ามาที่ภาพรวมแบบสด', 'Connect', 11500); }
  else { const v = st.get(), wait = (v.jobs ?? []).filter((j: any) => !j.done && !j.ok).length; say(wait ? 'Agentics: ยินดีต้อนรับกลับ · มี ' + wait + ' เรื่องรอคุณ' : 'Agentics: ยินดีต้อนรับกลับ ทุกอย่างทำงานปกติ', wait ? 'Jobs' : 'Main', 1500); }
}
// ลืมรหัสยาม: เข้าสู่ระบบใหม่ยืนยันตัวตนก่อน แล้วค่อยล้างรหัสและกล่องที่ล็อกของ Workspace นี้
function guardReset() {
  const w = window as any;
  w.__ecoGuardReset = () => { if (confirm('รีเซ็ต Passcode ยาม: ต้องเข้าสู่ระบบอีกครั้งเพื่อยืนยันว่าเป็นคุณ แล้วกล่องที่ล็อกใน Workspace นี้จะถูกปลดทั้งหมด')) { sessionStorage.setItem('eco-gr', '1'); location.href = '/logout?next=guard'; } };
  if (sessionStorage.getItem('eco-gr')) fetch('/api/auth/fresh', { cache: 'no-store' }).then((r) => r.json()).then(async (j) => { sessionStorage.removeItem('eco-gr'); if (!j.fresh) return; const r = await w.__ecoReal.guard({ ws: w.__hooseEco4.cur(), do: 'reset' }); if (!r.ok) { toast(r.say ?? 'รีเซ็ตไม่ได้', 'bad'); return; } w.__hooseEco4.set(() => ({ lock: null, locks: [] })); toast('ยืนยันตัวตนแล้ว · ตั้ง Passcode ยามใหม่ได้เลย'); setTimeout(() => dispatchEvent(new CustomEvent('hoose-guard', { detail: { do: 'set' } })), 900); }).catch(() => {});
  w.__ecoJoin = async (code: string) => { if (await joinParty(code)) { celebrate(); toast('🎉 เข้าร่วม Workspace แล้ว'); setTimeout(() => location.reload(), 900); } };
}
// วางกล่องที่เป็น React ตรงจุดที่หน้าภาพรวมเว้นไว้ (data-after-today, data-subs)
function Slot({ at: mark, children }: { at: string; children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => { let d: HTMLElement | null = null, t = 0; const find = () => { const m = document.querySelector('main'); if (!m) { t = window.setTimeout(find, 200); return; } d = document.createElement('div'); const at = m.querySelector('[' + mark + ']') ?? m.children[1] ?? null; (at?.parentNode ?? m).insertBefore(d, at); setHost(d); }; find(); return () => { clearTimeout(t); d?.remove(); }; }, [mark]);
  return host ? createPortal(children, host) : null;
}
export function Proto({ name, user }: { name: string; user: { id: string; owner: boolean } }) {
  const [ready, setReady] = useState(false), [err, setErr] = useState('');
  const own = name === 'Connect';
  useEffect(() => { let live = true; (setOwner(user.owner), installReal(), bootSync(user.id)).then(() => own ? Promise.all([prepare('Top'), prepare('Copilot')]).then(() => undefined) : prepare(name)).then(() => { watch(); guardReset(); (window as any).__ecoReal.resume(); members(name, () => (window as any).__hooseEco4); if (live) setReady(true); setTimeout(() => hello(user.id), 300); if (new URLSearchParams(location.search).get('pw') === 'off') { history.replaceState(null, '', location.pathname); toast('ยืนยันอีเมลด้วย Google แล้ว · รหัสผ่านเดิมถูกยกเลิก ตั้งใหม่ได้จาก “ลืมรหัสผ่าน”'); } }, (e) => live && setErr(String(e))); return () => { live = false; }; }, [name, user.id, user.owner, own]);
  if (err) return <p style={{ padding: 24, font: '14px Inter, sans-serif' }}>เปิดหน้านี้ไม่ได้: {err}</p>;
  if (!ready) return <div aria-busy="true" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F6F6F8', color: '#5E6068', font: '14px Inter, sans-serif' }}>กำลังเปิด…</div>;
  const bar = (window as any).__ecoTrusted === false ? <VerifyBar /> : null;
  if (own) { const T = component('Top'), Co = component('Copilot'); return <div style={{ minHeight: '100vh', background: '#F6F6F8' }}>{bar}{T && <T page="Connect" width="1280" />}<Connect />{Co && <Co page="Connect" />}</div>; }
  const C = component(name); return C ? <>{bar}{<C />}{name === 'Main' && <><Slot at="data-subs"><SubsBoard /></Slot><Slot at="data-after-today"><LiveBoard /></Slot></>}</> : <p>ไม่พบหน้า {name}</p>;
}
