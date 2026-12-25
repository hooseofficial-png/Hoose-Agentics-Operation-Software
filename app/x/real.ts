// สะพานจากหน้าจอไป API จริง: Claude, ไฟล์ และ Passcode ยาม · ไม่มีผลลัพธ์ที่แต่งจากกฎ ถ้าไม่สำเร็จจะบอกเหตุผลและให้ลองใหม่
// งานทุกชิ้นมี rq (id คำขอ) เก็บไว้กับตัวงาน: เปลี่ยนหน้า รีเฟรช หรือสลับ Workspace แล้วกลับมารับคำตอบเดิมได้โดยไม่หัก credits ซ้ำ
import { toast, celebrate } from './fx';
import { office } from './office';
import { pilotUi } from './pilot';
import type { Told } from './settle';
import { patch, whoIs } from '@/lib/outcome';
type Res = { ok: boolean; data?: any; say?: string; busy?: boolean };
const rid = () => crypto.randomUUID().replace(/-/g, '');
const store = () => (window as any).__hooseEco4;
// ใน Workspace ร่วม คนที่สั่งเท่านั้นที่ถามผลได้ (คำขอผูกกับบัญชี) · เครื่องของสมาชิกคนอื่นรอผลผ่านการซิงก์
const me = () => { try { return localStorage.getItem('eco-owner') ?? ''; } catch { return ''; } };
const clip = (s: unknown, n: number) => String(s ?? '').slice(0, n);
const wait = (ms: number) => new Promise((f) => setTimeout(f, ms));
const note = (text: string, st = 'warn', page = 'Library') => store()?.set((v: any) => ({ notes: [{ id: rid().slice(0, 12), text, page, st, at: Date.now() }, ...(v.notes ?? [])].slice(0, 30) }));
const SAY: Record<string, string> = { off: 'AI ยังปิดอยู่ เจ้าของเปิดได้ที่หน้า Connect', credits: 'credits ไม่พอ', plan: 'แพ็กเกจนี้ยังสร้างของใหม่ไม่ได้', budget: 'งบ AI เดือนนี้เต็มแล้ว', too_long: 'ข้อมูลยาวเกิน ลองลดไฟล์ใน Pool' };
const why = (b: any) => b?.say ?? SAY[b?.error] ?? 'ทำไม่สำเร็จ ลองใหม่อีกครั้ง';
const mask = (t: string) => t.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '••••').replace(/\d(?:[ -]?\d){12,15}/g, '••••').replace(/(?:\+66|0)[ -]?\d(?:[ -]?\d){7,8}/g, '••••');
// Workspace ที่เพิ่งสร้างอาจยังบันทึกไม่ถึง server: บันทึกให้เสร็จแล้วลองอีกครั้งเดียว
async function api(url: string, init: RequestInit & { json?: unknown } = {}): Promise<{ ok: boolean; net?: boolean; b: any }> { const r = await call(url, init); return !r.ok && r.b?.error === 'ws_unknown' && await (window as any).__ecoFlush?.() ? call(url, init) : r; }
async function call(url: string, init: RequestInit & { json?: unknown } = {}): Promise<{ ok: boolean; net?: boolean; b: any }> {
  try { const { json, ...x } = init, r = await fetch(url, { cache: 'no-store', ...x, ...(json !== undefined ? { method: x.method ?? 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(json) } : {}) }); if (r.status === 401) location.href = '/login'; return { ok: r.ok, b: await r.json().catch(() => ({ say: r.status === 413 ? 'ข้อมูลใหญ่เกินไป' : undefined })) }; }
  catch { return { ok: false, net: true, b: { say: 'ต่ออินเทอร์เน็ตไม่ได้' } }; }
}
// ตัวเลข credits ในหน้าตาให้ตรงกับ server ทุกครั้งหลังใช้ AI
async function refresh() {
  const { ok, b: s } = await api('/api/state?lite=1'); if (!ok) return;
  let a: any = {}; try { a = JSON.parse(localStorage.getItem('page:hoose-acct') ?? '{}'); } catch {}
  localStorage.setItem('page:hoose-acct', JSON.stringify({ ...a, plan: s.plan, used: { ...(a.used ?? {}), [s.plan]: Math.max(0, s.planCredits - s.creditsLeft) } })); store()?.set(() => ({}));
}

/* ---------- คำขอ Claude ที่รับคำตอบต่อได้ ---------- */
const going = new Set<string>(), got = new Map<string, Res>();
const was = new Map<string, any>();   // ค่าก่อนสั่งแก้ เทรน หรือสรุป ใช้ถอยกลับเมื่อมีคนอื่นสั่งชิ้นเดียวกันอยู่
// ถามผลของคำขอเดิม: ยังทำอยู่ก็รอ · ไม่พบคำขอ = ส่งไปไม่ถึง
async function follow(id: string, until: number, lost = 0): Promise<Res> {
  while (Date.now() < until) {
    const r = await api('/api/ai?id=' + id);
    if (r.ok) { if (r.b.status === 'done' && r.b.data) return { ok: true, data: r.b.data }; if (r.b.status === 'refunded') return { ok: false, say: why(r.b) }; } else if (!r.net && ++lost > 2) return { ok: false, say: 'คำขอไปไม่ถึงระบบ ลองใหม่อีกครั้ง' };
    await wait(2500);
  }
  return { ok: false, say: 'Claude ใช้เวลานานเกินไป ลองใหม่อีกครั้ง' };
}
async function ask(id: string, body: any): Promise<Res> {
  going.add(id);
  try { const r = await api('/api/ai', { json: { ws: store()?.cur(), ...body, requestId: id } }); if (r.ok && r.b.kept === false) toast('ได้ผลงานแล้ว แต่ยังเก็บลงประวัติถาวรไม่ได้ · ดาวน์โหลด .md เก็บไว้ใน Library ได้', 'bad'); if (r.ok) return { ok: true, data: r.b.data }; if (r.net || r.b.error === 'duplicate' || !(r.b.error || r.b.say)) return await follow(id, Date.now() + 100_000); return { ok: false, say: why(r.b), busy: r.b.error === 'busy' }; }
  finally { going.delete(id); refresh(); }
}
const run = (id: string, body: any) => { ask(id, body).then((r) => { got.set(id, r); settle(); }); };

/* ---------- ข้อมูลที่ Agents ใช้คิด ---------- */
// ผังโครงสร้างของ Workspace: Agents อ่านก่อนลงมือ เพื่อทำตาม Process ที่ถูกต้อง
function structure() {
  const v = store()?.get() ?? {}, o = v.org ?? {}, nm = (n: any) => n.name ?? v.teams?.[n.team]?.name ?? (n.key ? n.key : 'กล่อง'), by = Object.fromEntries((o.nodes ?? []).map((n: any) => [n.id, nm(n)]));
  const boxes = (o.nodes ?? []).slice(0, 40).map((n: any) => n.memo ? { note: clip(n.name, 600) } : ({ name: clip(nm(n), 60), detail: clip(n.text ?? (n.roles ?? []).join(', '), 200) }));
  const links = (o.links ?? []).slice(0, 60).map((l: any) => clip(by[l.a] ?? '?', 40) + ' → ' + clip(by[l.b] ?? '?', 40));
  return boxes.length ? { boxes, links } : undefined;
}
// สิ่งที่ Agent ตัวนี้เรียนรู้จากไฟล์ที่ Claude อ่านให้ + คำสอนที่คนเขียน
function knows(key: string, max: number) {
  const v = store().get(), own = key.startsWith('a:') ? v.assets.find((a: any) => 'a:' + a.id === key)?.prompt : v.mem?.[key]?.text, mine = v.data.filter((d: any) => d.to.includes(key));
  return clip([own, ...mine.flatMap((d: any) => [...(d.learned ?? []), ...(d.avoid ?? []).map((t: string) => 'ห้าม: ' + t)]), ...mine.filter((d: any) => !d.learned?.length && d.text).map((d: any) => clip(d.text, 400))].filter(Boolean).join('\n'), max);
}
// แหล่งอ้างอิงของผลงาน: ไฟล์ที่อัปโหลดส่งเป็น id · โน้ตและลิงก์ส่งข้อความ · ลูกค้าที่สรุปแล้วใช้สรุปแทนไฟล์
function sources(a: any) {
  const v = store().get(), files: any[] = [], skip: string[] = [], clients: any[] = [], done = new Set<string>();
  for (const r of (a.refs ?? []).filter((x: any) => x.type === 'client')) { const f = v.folders.find((x: any) => 'c:' + x.id === r.key); if (!f) continue; const own = (v.sources ?? []).filter((x: any) => x.client === f.id && (x.file || x.text?.trim())); const fresh = f.sum && !own.some((x: any) => x.at > f.sum.at); clients.push({ name: f.name, ...(fresh ? { summary: { ...f.sum, at: undefined } } : {}) }); if (fresh) own.forEach((x: any) => done.add('f:' + x.id)); }
  for (const r of (a.refs ?? []).filter((x: any) => x.type === 'src')) { if (done.has(r.key)) continue; const x = (v.sources ?? []).find((y: any) => 'f:' + y.id === r.key); if (!x) continue; if (x.file) files.push({ ref: r.n, id: x.file, name: x.name, ft: x.ft, text: x.text }); else if (x.text?.trim()) files.push({ ref: r.n, name: x.name, text: x.text }); else if (!x.memo) skip.push(x.name); }
  return { files, skip, clients };
}
function job(a: any) {
  const v = store().get(), light = a.kind === 'agent' || a.kind === 'flow', { files, skip, clients } = sources(a), n = Math.max(1, a.parts?.length ?? 1), flow = v.flows?.[a.pid];
  const lib = (a.refs ?? []).filter((r: any) => r.key.startsWith('l:')).map((r: any) => v.assets.find((x: any) => 'l:' + x.id === r.key)).filter(Boolean).slice(0, 3).map((x: any) => ({ name: x.name, body: clip((x.body ?? []).map((b: any) => b.t + ': ' + b.p).join('\n') || x.prompt, 900) }));
  const proto: any = { kind: a.kind, client: a.client, clients, process: a.proc, steps: flow ? flow.nodes.filter((x: any) => x.type === 'think').map((x: any) => clip(x.name + ': ' + (x.text ?? ''), 200)) : [], outline: flow ? [] : a.outline ?? [], chain: a.chain, corrections: a.extra ?? [], library: lib, structure: structure(),
    agents: (a.parts ?? []).map((p: any) => ({ key: p.key, name: p.name, note: p.note, knows: knows(p.key, Math.floor((light ? 1200 : 2400) / n)) })) };
  if (light) { proto.files = files.map((f) => ({ ref: f.ref, name: f.name, text: clip(f.text, 1500) })); files.filter((f) => f.ft === 'pdf').forEach((f) => skip.push(f.name)); }
  return { skip, body: { action: a.kind === 'agent' ? 'agent' : a.kind === 'flow' ? 'think' : files.length ? 'deliver_ref' : 'deliver', text: a.prompt || a.name, proto, ...(files.length && !light ? { files: files.slice(0, 10).map((f) => f.id ? { ref: f.ref, id: f.id } : { ref: f.ref, name: f.name, text: f.text }) } : {}) } };
}

// บอก server ว่าเป็นผลงานชิ้นไหน เพื่อเก็บทุกรอบไว้ถาวร (Agent ไม่ใช่ผลงาน)
const keepAs = (a: any, reason: string) => a.kind === 'agent' ? {} : { asset: { id: a.id, kind: a.kind, name: clip(a.name, 120), why: clip(reason, 500), parts: (a.parts ?? []).slice(0, 20).map((p: any) => ({ key: p.key, name: p.name })) } };

/* ---------- รับคำตอบไปใส่ในงาน ---------- */
const patchIn = (list: string, id: string, f: (x: any) => any) => store().set((v: any) => ({ [list]: (v[list] ?? []).map((x: any) => x.id === id ? f(x) : x) }));
const sect = (s: any, parts: any[]) => ({ t: s.title, p: (s.points ?? []).join(' · '), who: whoIs(s.who, parts), ref: s.ref ? 'REF ' + s.ref : '' });
const round = (x: any, body: any[], reason: string, more: any = {}) => { const vers = [...(x.vers ?? []), { body, extra: more.extra ?? x.extra ?? [], refs: x.refs, why: reason }].slice(-12); return { ...x, ...more, ai: 'done', err: '', rq: '', body, vers, cur: vers.length - 1, ver: (x.vers ?? []).length ? (x.ver ?? 1) + 1 : x.ver ?? 1 }; };
const APPLY: Record<string, (x: any, d: any) => any> = {
  make: (x, d) => x.kind === 'agent' ? { ...x, ai: 'done', err: '', rq: '', name: d.name || x.name, duty: d.duty || x.duty, can: d.can ?? x.can, prompt: d.prompt || x.prompt, limits: d.limits ?? [] }
    : x.kind === 'flow' ? { ...round(x, (d.steps ?? []).map((s: any) => ({ t: s.name, p: s.how, who: '', ref: '' })), x.why || 'รอบแรก'), decide: d.decide, missing: d.decide ? ['คุณต้องตัดสินใจ: ' + d.decide] : [] }
    : round(x, (d.sections ?? []).map((s: any) => sect(s, x.parts ?? [])), x.why || 'รอบแรก', { name: x.name || d.name, missing: d.missing ?? [] }),
  fix: (x, d) => {
    const extra = [...(x.extra ?? []), x.ask]; if (x.kind === 'agent') return { ...x, ai: 'done', job: 'make', err: '', rq: '', extra, name: d.name || x.name, duty: d.duty || x.duty, can: d.can ?? x.can, prompt: d.prompt || x.prompt, limits: d.limits ?? x.limits, ver: (x.ver ?? 1) + 1 };
    // คำตอบที่เปิดจากรอบที่เก็บถาวร (เกิน 7 วัน) มาเป็นผลงานเต็ม ไม่ใช่รายการแก้
    const to = (s: any) => sect(s, x.parts ?? []), out = d.sections ? d.sections.map(to) : patch(x.body ?? [], d.changes, to);
    return round(x, out, clip(x.ask, 40), { extra, job: 'make' });
  },
};
// คำตอบว่า "ไม่มีข้อมูล" ไม่ใช่ข้อมูล: ตัดออก ไม่ให้ถูกเติมลงโฟลเดอร์แล้วนับว่าครบ
const none = (t: any) => typeof t !== 'string' || !t.trim() || /^(ไม่มี|ไม่พบ|ไม่ได้ระบุ|ไม่ระบุ|ยังไม่มี|ยังไม่ระบุ)(ข้อมูล|ใน|ระบุ|\s|$)/.test(t.trim()) || /^(n\/a|none|-)$/i.test(t.trim());
const tidy = (d: any) => ({ ...d, ...Object.fromEntries(['company', 'brand', 'audience', 'framework'].map((k) => [k, none(d[k]) ? '' : d[k]])), past: (d.past ?? []).filter((t: any) => !none(t)) });
const LISTS = ['assets', 'data', 'folders'];
// ทุกครั้งที่ข้อมูลเปลี่ยน: งานไหนได้คำตอบแล้วก็ใส่ให้ งานไหนค้างจากหน้าก่อนก็ไปถามผลต่อ
let busyS = false;
function settle() {
  const st = store(); if (!st || busyS) return; busyS = true;
  try {
    for (const l of LISTS) for (const x of st.get()[l] ?? []) {
      if (x.ai !== 'run' || (x.rqBy && x.rqBy !== me())) continue; if (!x.rq) { if (Date.now() - (x.at ?? 0) > 120_000) patchIn(l, x.id, (y) => ({ ...y, ai: 'fail', err: 'งานนี้ค้างจากครั้งก่อน ลองใหม่อีกครั้ง' })); continue; }
      const r = got.get(x.rq); if (!r) { if (!going.has(x.rq)) { const id = x.rq; going.add(id); follow(id, Date.now() + 90_000).then((q) => { going.delete(id); got.set(id, q); settle(); }); } continue; }
      got.delete(x.rq); const nm = x.name || 'งาน';
      // มีคนอื่นสั่งชิ้นนี้อยู่: ถอยสิ่งที่เครื่องนี้เพิ่งจดไว้กลับ (ก่อนซิงก์) งานของคนแรกจึงไม่ถูกทับ
      if (r.busy) { const back = was.get(x.rq) ?? { ai: 'fail', err: r.say, rq: '' }; was.delete(x.rq); patchIn(l, x.id, (y) => ({ ...y, ...back })); toast(r.say!, 'bad'); continue; }
      was.delete(x.rq);
      if (!r.ok) { const keep = l === 'assets' && x.job === 'fix'; patchIn(l, x.id, (y) => ({ ...y, ai: keep ? 'done' : 'fail', job: keep ? 'make' : y.job, err: r.say, rq: '' })); note('Claude: “' + clip(nm, 40) + '” ไม่สำเร็จ · ' + r.say, 'warn', l === 'data' ? 'Data' : 'Library'); toast((keep ? 'แก้ไม่สำเร็จ ของเดิมยังอยู่: ' : 'ไม่สำเร็จ: ') + r.say, 'bad'); continue; }
      const d = r.data;
      if (l === 'assets') { patchIn(l, x.id, (y) => APPLY[y.job === 'fix' ? 'fix' : 'make'](y, d)); toast(x.job === 'fix' ? 'แก้เป็นรอบใหม่แล้ว' : 'Claude เขียน “' + clip(nm, 40) + '” เสร็จแล้ว'); if (x.job === 'fix') celebrate(); }
      else if (l === 'data') { patchIn(l, x.id, (y) => ({ ...y, ai: 'done', err: '', rq: '', say: d.say, learned: (d.learned ?? []).slice(0, 8), avoid: (d.avoid ?? []).slice(0, 8), readAt: Date.now() })); toast('อ่าน “' + clip(nm, 40) + '” แล้ว · จำได้ ' + (d.learned ?? []).length + ' ข้อ'); }
      else { patchIn(l, x.id, (y) => ({ ...y, ai: 'done', err: '', rq: '', sum: { ...tidy(d), at: Date.now() } })); toast('สรุปลูกค้า ' + clip(nm, 40) + ' แล้ว'); }
    }
  } finally { busyS = false; }
}
// คำตอบประชุมของ Claude → ผลงานทีม
function compose(base: any, agents: any[], d: any) {
  const by = (k: string) => agents.find((a) => a.key === k), at = (k: string) => base.mix.find((x: any) => x.key === k)?.attr ?? 'c';
  const said = (d.turns ?? []).filter((t: any) => by(t.agent)), pct = (k: string) => (d.mix ?? []).filter((x: any) => x.agent === k).reduce((n: number, x: any) => n + Math.max(0, x.pct), 0);
  const keys: string[] = [...new Set<string>(said.map((t: any) => t.agent))], total = keys.reduce((n, k) => n + pct(k), 0); if (!keys.length || !d.result?.length) return null;
  const mix = keys.map((k) => ({ key: k, name: by(k).name, attr: at(k), text: said.find((t: any) => t.agent === k).idea, pct: Math.round(total ? pct(k) / total * 100 : 100 / keys.length) }));
  return { turns: said.map((t: any) => ({ key: t.agent, attr: at(t.agent), text: t.idea + (t.from ? ' (จาก ' + t.from + ')' : '') })), out: { ...base, at: Date.now(), name: d.title || base.name, mix, lines: d.result, report: d.report, ai: true } };
}
const met = new Map<string, Res | null>();
const meetAsk = (req: any) => { const id = req.requestId; if (!met.has(id)) { met.set(id, null); const { requestId, ...body } = req; ask(id, body).then((r) => met.set(id, r)); } return met.get(id); };

/* ---------- ไฟล์ ---------- */
const size = (n: number) => n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
// ไฟล์ที่ถูกลบออกจาก Workspace นี้จนไม่มีใครอ้างถึง: ลบออกจาก server ด้วย (รอ 15 วินาทีเผื่อกู้จากถัง)
const filesIn = (v: any) => new Set<string>([...(v.sources ?? []), ...(v.data ?? []), ...(v.trash ?? []).map((t: any) => t.item ?? {})].map((x: any) => x.file).filter(Boolean));
// Agent จาก GHOLA ที่ออกจากถังแล้ว: ลบ key ที่เก็บไว้บน server ด้วย
const linksIn = (v: any) => new Set<string>([...(v.assets ?? []), ...(v.trash ?? []).map((t: any) => t.item ?? {})].map((x: any) => x.mod?.link).filter(Boolean));
let had = { ws: '', set: new Set<string>(), work: new Set<string>(), link: new Set<string>() };
// ผลงานที่ออกจากถังขยะแล้ว: ลบประวัติบน server ด้วย · server ตรวจซ้ำว่าไม่มีใครอ้างถึงก่อนลบ
const worksIn = (v: any) => new Set<string>([...(v.assets ?? []), ...(v.trash ?? []).filter((t: any) => t.type === 'asset').map((t: any) => t.item ?? {})].filter((x: any) => x.kind !== 'agent').map((x: any) => x.id).filter(Boolean));
function sweep() { const st = store(), ws = st.cur(), now = filesIn(st.get()), work = worksIn(st.get()), link = linksIn(st.get()); if (had.ws === ws) for (const id of had.link) if (!link.has(id)) setTimeout(() => { if (st.all()[ws] && !linksIn(st.all()[ws]).has(id)) api('/api/agent-keys?ws=' + encodeURIComponent(ws) + '&id=' + id, { method: 'DELETE' }); }, 15_000);
  if (had.ws === ws) for (const id of had.work) if (!work.has(id)) setTimeout(async () => { if (st.all()[ws] && !worksIn(st.all()[ws]).has(id)) { await (window as any).__ecoFlush?.(); api('/api/outcomes?ws=' + encodeURIComponent(ws) + '&asset=' + encodeURIComponent(id), { method: 'DELETE' }); } }, 15_000);
  if (had.ws === ws) for (const id of had.set) if (!now.has(id)) setTimeout(() => { if (st.all()[ws] && !filesIn(st.all()[ws]).has(id)) api('/api/files/' + id, { method: 'DELETE' }); }, 15_000); had = { ws, set: now, work, link }; }

export function installReal() {
  const w = window as any; if (w.__ecoReal) return;
  // แจ้งผลของห้อง: อยู่ในออฟฟิศเห็นในบันทึกความเคลื่อนไหว · อยู่หน้าอื่นเด้งบอกและขึ้นกระดิ่ง
  const tell = (t: Told) => { const who = (t.solo ? '' : 'ห้อง ') + t.room; dispatchEvent(new CustomEvent('eco-room', { detail: t })); if (t.done) dispatchEvent(new CustomEvent('eco-yay', { detail: { t: who + ' ทำเสร็จแล้ว' } })); if (!/^\/office\/?$/i.test(location.pathname)) { note(who + ' ' + t.text, t.tone === 'bad' ? 'warn' : 'ok', 'Office'); if (!t.done) toast(who + ' ' + t.text, t.tone === 'bad' ? 'bad' : undefined); } };
  w.__ecoOffice = office({ store, tell, api, why, refresh, knows, link: (key) => store()?.get().assets.find((a: any) => 'a:' + a.id === key)?.mod?.link, ws: () => store()?.cur() });
  // ระหว่างที่คำขอยังส่งไม่ถึง server ให้ถามก่อนปิดหน้า · หลังจากนั้นกลับมารับคำตอบได้
  let sending = 0; addEventListener('beforeunload', (e) => { if (sending) e.preventDefault(); });
  w.__ecoReal = {
    // เรียกครั้งเดียวหลังข้อมูลพร้อม: รับงานที่ค้างจากหน้าก่อน
    resume() { const st = store(); if (!st || w.__ecoOn) return; w.__ecoOn = true; had = { ws: st.cur(), set: filesIn(st.get()), work: worksIn(st.get()), link: linksIn(st.get()) }; let t: any; st.on(() => { clearTimeout(t); t = setTimeout(() => { sweep(); settle(); w.__ecoOffice.settle(); }, 400); }); settle(); w.__ecoOffice.settle(); },
    make(id: string, reason = '') {
      const a = store().get().assets.find((x: any) => x.id === id); if (!a) return; const { body, skip } = job(a), rq = rid(); going.add(rq);
      if (skip.length) toast('Claude อ่านไม่ได้: ' + skip.slice(0, 3).join(', ') + (a.kind === 'agent' || a.kind === 'flow' ? ' (งานนี้ยังไม่อ่าน PDF)' : ' · อัปโหลดไฟล์นั้นใหม่'), 'bad');
      patchIn('assets', id, (x) => ({ ...x, ai: 'run', job: 'make', err: '', rq, rqBy: me(), why: reason })); run(rq, { ...body, item: id, ...keepAs(a, reason) });
    },
    fix(id: string, text: string) {
      const a = store().get().assets.find((x: any) => x.id === id); if (!a) return; const rq = rid(); going.add(rq);
      const work = a.kind === 'agent' ? { name: a.name, duty: a.duty, can: a.can, prompt: a.prompt, limits: a.limits ?? [] } : { name: a.name, client: a.client ?? '', sections: (a.body ?? []).map((s: any, i: number) => ({ at: i + 1, title: s.t, points: [s.p], who: s.who, ref: Number(String(s.ref ?? '').match(/^REF (\d+)$/)?.[1] ?? 0) })) };
      was.set(rq, { ai: a.ai, job: a.job, ask: a.ask, err: a.err, rq: a.rq, rqBy: a.rqBy });
      patchIn('assets', id, (x) => ({ ...x, ai: 'run', job: 'fix', ask: text, err: '', rq, rqBy: me() })); run(rq, { action: a.kind === 'agent' ? 'refine' : 'fix', text, item: id, proto: { work }, ...keepAs(a, text) });
    },
    // ประวัติถาวรของผลงาน: รายการรอบ หรือเนื้อหาของรอบเดียวในรูปที่หน้าจอใช้
    async history(id: string, n?: number) {
      const { ok, b } = await api('/api/outcomes?ws=' + encodeURIComponent(store().cur()) + '&asset=' + encodeURIComponent(id) + (n ? '&round=' + n : '')); if (!ok) return { ok: false, say: why(b) };
      return n ? { ok: true, body: (b.body.sections ?? []).map((s: any) => ({ t: s.title, p: (s.points ?? []).join(' · '), who: s.who, ref: s.ref ? 'REF ' + s.ref : '' })) } : { ok: true, rounds: b.rounds };
    },
    // ส่งออก PDF หรือ PowerPoint: บันทึกของล่าสุดขึ้น server ก่อน แล้วให้ server ทำไฟล์
    async exportFile(id: string, as: 'pdf' | 'pptx', n?: number) {
      const ws = store().cur(); if (!n && await w.__ecoFlush?.() === false) return { ok: false, say: 'ยังบันทึกฉบับล่าสุดไม่สำเร็จ ลองใหม่อีกครั้ง' };
      let r: Response, file: Blob; try { r = await fetch('/api/outcomes/file?ws=' + encodeURIComponent(ws) + '&asset=' + encodeURIComponent(id) + '&as=' + as + (n ? '&round=' + n : ''), { cache: 'no-store' }); if (r.status === 401) location.href = '/login'; if (!r.ok) return { ok: false, say: why(await r.json().catch(() => ({}))) }; file = await r.blob(); } catch { return { ok: false, say: 'ต่ออินเทอร์เน็ตไม่ได้' }; }
      const u = URL.createObjectURL(file), l = document.createElement('a'); l.href = u; l.download = decodeURIComponent(r.headers.get('content-disposition')?.match(/filename\*=UTF-8''(\S+)/)?.[1] ?? 'export.' + as); document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); return { ok: true };
    },
    // เทรน: Claude อ่านข้อมูลหนึ่งชิ้น แล้วเก็บเฉพาะสิ่งที่ Agent ตัวนี้ควรจำ
    train(id: string, key: string) {
      const v = store().get(), f = v.data.find((x: any) => x.id === id); if (!f) return; const own = v.assets.find((a: any) => 'a:' + a.id === key), rq = rid(); going.add(rq);
      was.set(rq, { ai: f.ai, err: f.err, rq: f.rq, rqBy: f.rqBy });
      patchIn('data', id, (x) => ({ ...x, ai: 'run', err: '', rq, rqBy: me() })); run(rq, { action: 'train', item: id, text: 'อ่าน REF 1 แล้วสกัดสิ่งที่ Agent ตัวนี้ควรจำ', proto: { agent: { name: own?.name ?? key, duty: own?.duty, prompt: clip(own?.prompt ?? v.mem?.[key]?.text, 1500) }, topic: f.topic }, files: [f.file ? { ref: 1, id: f.file } : { ref: 1, name: f.name, text: f.text }] });
    },
    // สรุปลูกค้า: อ่านทุกไฟล์และข้อความในโฟลเดอร์ครั้งเดียว
    sum(id: string) {
      const v = store().get(), f = v.folders.find((x: any) => x.id === id), own = (v.sources ?? []).filter((x: any) => x.client === id && (x.file || x.text?.trim())); if (!f || !own.length) return; const rq = rid(); going.add(rq); if (own.length > 10) toast('อ่านได้ครั้งละ 10 รายการ จึงใช้ 10 รายการล่าสุด', 'bad');
      was.set(rq, { ai: f.ai, err: f.err, rq: f.rq, rqBy: f.rqBy, at: f.at });
      patchIn('folders', id, (x) => ({ ...x, ai: 'run', err: '', rq, rqBy: me(), at: Date.now() })); run(rq, { action: 'client_sum', item: id, text: 'สรุปลูกค้า ' + f.name, proto: { client: f.name, parts: own.map((x: any) => (x.part ?? 'อื่น ๆ') + ': ' + x.name) }, files: own.slice(0, 10).map((x: any, i: number) => x.file ? { ref: i + 1, id: x.file } : { ref: i + 1, name: x.name, text: x.text }) });
    },
    async upload(f: File): Promise<any> {
      if (f.size > 4 * 1024 * 1024) return { ok: false, say: 'ใหญ่เกิน 4 MB' }; if (!f.size) return { ok: false, say: 'ไฟล์ว่าง' };
      if (/\.pdf$/i.test(f.name) && !localStorage.getItem('eco-pdf-ok')) { if (!confirm('PDF จะถูกเข้ารหัสและเก็บในบัญชีของคุณ\n\nเมื่อสั่งงานที่ใช้ไฟล์นี้ ระบบจะส่งทั้งไฟล์ให้ Claude อ่าน และปิดบังเบอร์โทร อีเมล หรือเลขบัญชีข้างในให้ไม่ได้\n\nอัปโหลดต่อไหม')) return { ok: false, stop: true, say: 'ยกเลิกการอัปโหลดแล้ว' }; localStorage.setItem('eco-pdf-ok', '1'); }
      sending++; try {
        const { ok, b } = await api('/api/files?ws=' + encodeURIComponent(store().cur()) + '&name=' + encodeURIComponent(f.name.slice(0, 120)), { method: 'POST', body: f, headers: { 'content-type': 'application/octet-stream' } });
        if (!ok) { toast(clip(f.name, 40) + ': ' + why(b), 'bad'); return { ok: false, say: why(b) }; }
        return { ok: true, id: b.id, kind: b.kind, name: b.name, info: (b.kind === 'pdf' ? 'PDF' : (f.name.match(/\.(\w+)$/)?.[1] ?? 'ข้อความ').toUpperCase()) + ' · ' + size(b.size), text: b.kind === 'text' ? mask((await f.text()).slice(0, 12000)) : '' };
      } finally { sending--; }
    },
    // ลิงก์ที่ใส่ใน Pool หรือข้อมูลของ Agent: server อ่านข้อความในหน้านั้นมาให้
    async link(list: string, id: string, url: string) { const { ok, b } = await api('/api/read', { json: { url } }); patchIn(list, id, (x) => ok ? { ...x, text: mask(b.text), info: 'ลิงก์ · ' + Number(b.text.length).toLocaleString() + ' ตัวอักษร' } : { ...x, info: 'อ่านลิงก์ไม่ได้: ' + why(b) }); if (!ok) toast('อ่านลิงก์ไม่ได้: ' + why(b), 'bad'); },
    // Import: ตรวจ key กับ GHOLA ที่ server · key ไม่ถูกเก็บในหน้าจอ
    async agentKey(key: string) { const { ok, b } = await api('/api/agent-keys', { json: { ws: store().cur(), key } }); return ok ? { ok: true, ...b } : { ok: false, say: why(b) }; },
    async guard(q: any) { const { ok, b } = q.get ? await api('/api/guard?ws=' + encodeURIComponent(q.ws)) : await api('/api/guard', { json: q }); return ok ? { ...b, ok: true } : { ...b, ok: false, say: why(b) }; },
    pilot: pilotUi({ api, ask, rid, me, why, fix: (id, text) => w.__ecoReal.fix(id, text) }),
    // ทีมประชุม: Claude คิดแทนทุก Agent จากบทบาท ข้อมูล และ Process ของแต่ละคน · ไม่สำเร็จก็ไม่แต่งบทสนทนาขึ้นมาแทน
    plan(q: any) {
      const agents = q.agents.map((a: any) => ({ key: a.key, name: a.name, duty: a.duty, process: a.process, lead: a.key === q.head, learned: knows(a.key, 1500), steps: a.steps.slice(0, 12).map((t: string) => clip(t, 160)), data: a.data.slice(0, 6).map((t: string) => clip(t, 600)) }));
      return { action: 'team', by: me(), ws: store().cur(), text: q.prompt, requestId: rid(), proto: { team: q.team.name, goal: q.team.goal, ...(q.before ? { before: { team: q.before.by, name: q.before.name, result: q.before.lines } } : {}), agents } };
    },
    meet(m: any) {
      const id = m.req?.requestId; if (!id || (m.req.by && m.req.by !== me())) return; const r = meetAsk(m.req); if (!r) return; const x = store().get().meet; if (!x?.wait || x.req?.requestId !== id) return;
      const c = r.ok ? compose(m.out, m.req.proto.agents, r.data) : null; if (!c) { const say = r.ok ? 'ทีมประชุมแล้วแต่ไม่ได้ข้อสรุป ลองบอกโจทย์ให้ละเอียดขึ้น' : r.say!; store().set(() => ({ meet: null })); note('AI: ' + say, 'warn', 'Structure'); toast(say, 'bad'); return; }
      store().set((v: any) => { const { req, ...y } = v.meet; return { meet: { ...y, wait: false, t: Date.now(), i: 0, ...c } }; });
    },
    // ลองคิดตาม Process: หน้าโครงสร้างเรียกซ้ำจนกว่าจะได้คำตอบ
    proc(r: any) { const q = meetAsk(r.req); if (!q) return; const x = store().get().run; if (x?.req?.requestId !== r.req.requestId || x.done || x.err) return; const c = q.ok ? compose(r.base, r.req.proto.agents, q.data) : null; store().set((v: any) => ({ run: { ...v.run, ...(c ? { done: c.out } : { err: q.ok ? 'Claude คิดแล้วแต่ไม่ได้ข้อสรุป ลองใส่โจทย์ให้ละเอียดขึ้น' : q.say }) } })); },
  };
}
