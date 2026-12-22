// สะพานจากหน้าตาต้นแบบไปหา AI จริง: Sandbox สร้างร่างทันที แล้ว Claude เขียนเนื้อหาจริงทับ · credits หักที่ server
import { toast, celebrate } from './fx';
const rid = () => crypto.randomUUID().replace(/-/g, '');
const store = () => (window as any).__hooseEco4;
const post = async (url: string, body: unknown) => { try { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (r.status === 401) location.href = '/login'; return { ok: r.ok, b: await r.json().catch(() => ({})) }; } catch { return { ok: false, b: { say: 'ต่ออินเทอร์เน็ตไม่ได้' } }; } };
const clip = (s: string, n: number) => (s ?? '').slice(0, n);
const patch = (id: string, f: (a: any) => any) => store()?.set((v: any) => ({ assets: v.assets.map((x: any) => x.id === id ? f(x) : x) }));
const note = (text: string, st = 'warn') => store()?.set((v: any) => ({ notes: [{ id: rid().slice(0, 12), text, page: 'Sandbox', st, at: Date.now() }, ...(v.notes ?? [])].slice(0, 30) }));
// ตัวเลข credits ในหน้าตาให้ตรงกับ server ทุกครั้งหลังใช้ AI
async function refresh() {
  const r = await fetch('/api/state?lite=1', { cache: 'no-store' }); if (!r.ok) return; const s = await r.json();
  let a: any = {}; try { a = JSON.parse(localStorage.getItem('page:hoose-acct') ?? '{}'); } catch {}
  localStorage.setItem('page:hoose-acct', JSON.stringify({ ...a, plan: s.plan, used: { ...(a.used ?? {}), [s.plan]: Math.max(0, s.planCredits - s.creditsLeft) } })); store()?.set(() => ({}));
}
const toBody = (w: any, parts: any[]) => (w.sections ?? []).map((s: any) => ({ t: s.title, p: (s.points ?? []).join(' · '), who: parts.find((p) => p.key === s.who)?.name ?? s.who ?? '', ref: s.ref ? 'REF ' + s.ref : '' }));
function context(a: any, its: any[]) {
  let room = 9000; const files = its.filter((x) => x.type === 'src').map((x) => { const t = clip(x.x?.text ?? '', Math.max(0, Math.min(3000, room))); room -= t.length; return { ref: its.filter((y) => y.type === 'src').indexOf(x) + 1, name: x.name, via: x.via, text: t }; });
  return { kind: a.kind, client: a.client, process: a.proc, chain: a.chain, agents: (a.parts ?? []).map((p: any) => ({ key: p.key, name: p.name, note: p.note })), steps: (a.body ?? []).map((b: any) => b.t), files, structure: structure() };
}
// ผังโครงสร้างของ Workspace: Agents อ่านก่อนลงมือ เพื่อทำตาม Process ที่ถูกต้อง
function structure() {
  const v = store()?.get() ?? {}, o = v.org ?? {}, nm = (n: any) => n.name ?? v.teams?.[n.team]?.name ?? (n.key ? n.key : 'กล่อง'), by = Object.fromEntries((o.nodes ?? []).map((n: any) => [n.id, nm(n)]));
  const boxes = (o.nodes ?? []).slice(0, 40).map((n: any) => ({ name: clip(nm(n), 60), detail: clip(n.text ?? (n.roles ?? []).join(', '), 200) }));
  const links = (o.links ?? []).slice(0, 60).map((l: any) => clip(by[l.a] ?? '?', 40) + ' → ' + clip(by[l.b] ?? '?', 40));
  return boxes.length ? { boxes, links } : undefined;
}
const SAY: Record<string, string> = { off: 'AI ยังปิดอยู่ เจ้าของเปิดได้ที่หน้าบัญชี', credits: 'credits ไม่พอ', plan: 'แพ็กเกจนี้ยังสร้างของใหม่ไม่ได้', budget: 'งบ AI เดือนนี้เต็มแล้ว', too_long: 'ข้อมูลยาวเกิน ลองลดไฟล์ใน Pool' };
export function installReal() {
  const w = window as any; if (w.__ecoReal) return;
  w.__ecoReal = {
    async make(a: any, its: any[]) {
      const action = a.kind === 'agent' ? 'agent' : a.kind === 'flow' ? 'think' : 'deliver';
      patch(a.id, (x) => ({ ...x, ai: 'run' }));
      const { ok, b } = await post('/api/ai', { action, text: a.prompt || a.duty || a.name, requestId: rid(), proto: context(a, its) });
      if (!ok) { patch(a.id, (x) => ({ ...x, ai: 'fail' })); note('AI: ' + (b.say ?? SAY[b.error] ?? 'ทำไม่สำเร็จ') + ' · ตอนนี้เป็นร่างจากกฎ'); toast('Claude ยังทำงานนี้ไม่ได้: ' + (b.say ?? SAY[b.error] ?? 'ลองใหม่อีกครั้ง') + ' · ที่เห็นเป็นร่างจากกฎ', 'bad'); refresh(); return; }
      const d = b.data; toast('Claude เขียน “' + (a.name || 'ผลงาน') + '” เสร็จแล้ว');
      if (action === 'deliver') patch(a.id, (x) => { const body = toBody(d, x.parts ?? []); return { ...x, ai: 'done', name: x.name || d.name, body, vers: [{ ...(x.vers?.[0] ?? {}), body, why: 'รอบแรก · Claude' }, ...(x.vers ?? []).slice(1)], missing: d.missing ?? [] }; });
      else if (action === 'agent') patch(a.id, (x) => ({ ...x, ai: 'done', name: d.name || x.name, duty: d.duty || x.duty, can: d.can ?? x.can, prompt: d.prompt || x.prompt, limits: d.limits ?? [] }));
      else patch(a.id, (x) => ({ ...x, ai: 'done', body: (d.steps ?? []).map((s: any) => ({ t: s.name, p: s.how, who: '', ref: '' })), decide: d.decide }));
      refresh();
    },
    async ask(text: string, page: string, reply: (m: any) => void) {
      const v = store()?.get() ?? {}, PAGES = ['Main', 'Sandbox', 'Structure', 'Data', 'Library', 'Problems', 'Jobs', 'Account', 'Connect'];
      const proto = { page, teams: Object.values(v.teams ?? {}).map((t: any) => t.name).slice(0, 12), agents: (v.assets ?? []).filter((a: any) => a.kind === 'agent').map((a: any) => a.name).slice(0, 20), library: (v.assets ?? []).filter((a: any) => a.kind !== 'agent').map((a: any) => a.name).slice(0, 20), pages: PAGES };
      const { ok, b } = await post('/api/ai', { action: 'ask', text, requestId: rid(), proto });
      if (!ok) { reply({ me: false, text: b.say ?? SAY[b.error] ?? 'ตอนนี้ถาม Claude ไม่ได้' }); refresh(); return; }
      const acts = (b.data.actions ?? []).filter((x: any) => x.do === 'open_page' && PAGES.includes(x.target)).slice(0, 2).map((x: any) => ({ t: 'เปิด ' + x.target, do: 'go', page: x.target }));
      reply({ me: false, text: b.data.say, ...(acts.length ? { acts } : {}) }); refresh();
    },
    async fix(id: string, text: string) {
      const a = store()?.get().assets.find((x: any) => x.id === id); if (!a?.body) return;
      const work = { name: a.name, client: a.client ?? '', sections: a.body.map((s: any) => ({ title: s.t, points: [s.p], who: s.who, ref: 0 })), missing: [] };
      const { ok, b } = await post('/api/ai', { action: 'fix', text, requestId: rid(), proto: { work } });
      if (!ok) { note('AI: ' + (b.say ?? SAY[b.error] ?? 'แก้ไม่สำเร็จ')); toast('Claude แก้ไม่สำเร็จ: ' + (b.say ?? SAY[b.error] ?? 'ลองใหม่'), 'bad'); refresh(); return; }
      const secs = [...a.body];
      for (const c of b.data.changes ?? []) { const i = Math.max(0, Math.min(secs.length, (c.at ?? 1) - 1)), s = c.section && { t: c.section.title, p: (c.section.points ?? []).join(' · '), who: c.section.who ?? '', ref: c.section.ref ? 'REF ' + c.section.ref : '' }; if (c.do === 'replace' && s) secs[i] = s; else if (c.do === 'add' && s) secs.splice(i + 1, 0, s); else if (c.do === 'remove') secs.splice(i, 1); }
      celebrate(); toast('แก้เป็นรอบใหม่แล้ว');
      patch(id, (x) => { const vers = [...(x.vers ?? [])]; if (vers.length) vers[vers.length - 1] = { ...vers[vers.length - 1], body: secs }; return { ...x, body: secs, vers }; });
      refresh();
    },
  };
}
