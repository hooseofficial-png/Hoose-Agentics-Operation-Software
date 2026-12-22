// สะพานจากหน้าตาต้นแบบไปหา AI จริง: Sandbox สร้างร่างทันที แล้ว Claude เขียนเนื้อหาจริงทับ · credits หักที่ server
import { toast, celebrate } from './fx';
const rid = () => crypto.randomUUID().replace(/-/g, '');
const store = () => (window as any).__hooseEco4;
// ออกจากหน้าระหว่างรอ Claude งานจะหายทั้งที่หัก credits แล้ว จึงให้เบราว์เซอร์ถามก่อน
let busy = 0;
const asked = new Set<string>();
const post = async (url: string, body: unknown) => { busy++; try { return await send(url, body); } catch { return { ok: false, b: { say: 'ต่ออินเทอร์เน็ตไม่ได้' } as any }; } finally { busy--; } };
const send = async (url: string, body: unknown) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (r.status === 401) location.href = '/login'; return { ok: r.ok, b: await r.json().catch(() => ({})) }; };
const clip = (s: string, n: number) => (s ?? '').slice(0, n);
const patch = (id: string, f: (a: any) => any) => store()?.set((v: any) => ({ assets: v.assets.map((x: any) => x.id === id ? f(x) : x) }));
const note = (text: string, st = 'warn', page = 'Sandbox') => store()?.set((v: any) => ({ notes: [{ id: rid().slice(0, 12), text, page, st, at: Date.now() }, ...(v.notes ?? [])].slice(0, 30) }));
// ตัวเลข credits ในหน้าตาให้ตรงกับ server ทุกครั้งหลังใช้ AI
async function refresh() {
  const r = await fetch('/api/state?lite=1', { cache: 'no-store' }); if (!r.ok) return; const s = await r.json();
  let a: any = {}; try { a = JSON.parse(localStorage.getItem('page:hoose-acct') ?? '{}'); } catch {}
  localStorage.setItem('page:hoose-acct', JSON.stringify({ ...a, plan: s.plan, used: { ...(a.used ?? {}), [s.plan]: Math.max(0, s.planCredits - s.creditsLeft) } })); store()?.set(() => ({}));
}
const toBody = (w: any, parts: any[]) => (w.sections ?? []).map((s: any) => ({ t: s.title, p: (s.points ?? []).join(' · '), who: parts.find((p) => p.key === s.who)?.name ?? s.who ?? '', ref: s.ref ? 'REF ' + s.ref : '' }));
function context(a: any, its: any[]) {
  let room = 9000; const files = its.filter((x) => x.type === 'src').map((x) => { const t = clip(x.x?.text ?? '', Math.max(0, Math.min(3000, room))); room -= t.length; return { ref: its.filter((y) => y.type === 'src').indexOf(x) + 1, name: x.name, via: x.via, text: t }; });
  return { kind: a.kind, client: a.client, process: a.proc, chain: a.chain, agents: (a.parts ?? []).map((p: any) => ({ key: p.key, name: p.name, note: p.note, ...qsTag(p.key) })), steps: (a.body ?? []).map((b: any) => b.t), files, structure: structure() };
}
// ผังโครงสร้างของ Workspace: Agents อ่านก่อนลงมือ เพื่อทำตาม Process ที่ถูกต้อง
function structure() {
  const v = store()?.get() ?? {}, o = v.org ?? {}, nm = (n: any) => n.name ?? v.teams?.[n.team]?.name ?? (n.key ? n.key : 'กล่อง'), by = Object.fromEntries((o.nodes ?? []).map((n: any) => [n.id, nm(n)]));
  const boxes = (o.nodes ?? []).slice(0, 40).map((n: any) => ({ name: clip(nm(n), 60), detail: clip(n.text ?? (n.roles ?? []).join(', '), 200) }));
  const links = (o.links ?? []).slice(0, 60).map((l: any) => clip(by[l.a] ?? '?', 40) + ' → ' + clip(by[l.b] ?? '?', 40));
  return boxes.length ? { boxes, links } : undefined;
}
// Agent ที่มาจาก Quasar: key เต็มส่งไปตรวจที่ server ครั้งเดียว ในเบราว์เซอร์เก็บแค่รหัสลิงก์
const qsOf = (key: string) => (store()?.get().assets ?? []).find((a: any) => 'a:' + a.id === key)?.qs;
const qsTag = (key: string) => { const qs = qsOf(key), st = store(); return qs ? { qs, at: st.list().find((x: any) => x.id === st.cur())?.name ?? '' } : {}; };
const SAY: Record<string, string> = { off: 'AI ยังปิดอยู่ เจ้าของเปิดได้ที่หน้าบัญชี', credits: 'credits ไม่พอ', plan: 'แพ็กเกจนี้ยังสร้างของใหม่ไม่ได้', budget: 'งบ AI เดือนนี้เต็มแล้ว', too_long: 'ข้อมูลยาวเกิน ลองลดไฟล์ใน Pool' };
export function installReal() {
  const w = window as any; if (w.__ecoReal) return;
  addEventListener('beforeunload', (e) => { if (busy) e.preventDefault(); });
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
    // ทีมประชุม: Claude คิดแทนทุก Agent จากบทบาท ข้อมูล และ Process ของแต่ละคน · ไม่สำเร็จก็ไม่แต่งบทสนทนาขึ้นมาแทน
    // คำขอเก็บไว้ใน meet.req พร้อม id เดียว เปลี่ยนหน้าระหว่างรอแล้วหน้าใหม่รับคำตอบต่อได้โดยไม่หัก credits ซ้ำ
    plan(q: any) {
      const agents = q.agents.map((a: any) => ({ ...a, ...qsTag(a.key), lead: a.key === q.head, learned: clip(a.learned, 1500), steps: a.steps.slice(0, 12).map((t: string) => clip(t, 160)), data: a.data.slice(0, 6).map((t: string) => clip(t, 600)) }));
      return { action: 'team', text: q.prompt, requestId: rid(), proto: { team: q.team.name, goal: q.team.goal, ...(q.before ? { before: { team: q.before.by, name: q.before.name, result: q.before.lines } } : {}), agents } };
    },
    async meet(m: any) {
      const id = m.req?.requestId; if (!id || asked.has(id)) return; asked.add(id);
      const mine = () => { const x = store().get().meet; return x?.wait && x.req?.requestId === id; };
      const fail = (say: string) => { if (mine()) { store().set(() => ({ meet: null })); note('AI: ' + say, 'warn', 'Structure'); } refresh(); };
      let r: any; try { r = await send('/api/ai', m.req); } catch { setTimeout(() => asked.delete(id), 3000); return; }
      while (!r.ok && r.b.error === 'duplicate' && mine()) {
        await new Promise((f) => setTimeout(f, 2000));
        try { const g = await fetch('/api/ai?id=' + id, { cache: 'no-store' }), b = await g.json(); if (b.status === 'done' && b.data) r = { ok: true, b }; else if (b.status === 'refunded') r = { ok: false, b: { say: b.say } }; } catch {}
      }
      if (!mine()) return;
      if (!r.ok) return fail(r.b.say ?? SAY[r.b.error] ?? 'ทีมประชุมไม่สำเร็จ');
      const d = r.b.data, agents: any[] = m.req.proto.agents, by = (k: string) => agents.find((a) => a.key === k), at = (k: string) => m.out.mix.find((x: any) => x.key === k)?.attr ?? 'c';
      const said = (d.turns ?? []).filter((t: any) => by(t.agent)), pct = (k: string) => (d.mix ?? []).filter((x: any) => x.agent === k).reduce((n: number, x: any) => n + Math.max(0, x.pct), 0);
      const keys: string[] = [...new Set<string>(said.map((t: any) => t.agent))], total = keys.reduce((n, k) => n + pct(k), 0);
      if (!keys.length || !d.result?.length) return fail('ทีมประชุมแล้วแต่ไม่ได้ข้อสรุป ลองบอกโจทย์ให้ละเอียดขึ้น');
      const mix = keys.map((k) => ({ key: k, name: by(k).name, attr: at(k), text: said.find((t: any) => t.agent === k).idea, pct: Math.round(total ? pct(k) / total * 100 : 100 / keys.length) }));
      const turns = said.map((t: any) => ({ key: t.agent, attr: at(t.agent), text: t.idea + (t.from ? ' (จาก ' + t.from + ')' : '') }));
      store().set((v: any) => { const { req, ...x } = v.meet; return { meet: { ...x, wait: false, t: Date.now(), i: 0, turns, out: { ...x.out, name: d.title || x.out.name, mix, lines: d.result, report: d.report, ai: true } } }; });
      refresh();
    },
    qsCheck: (key: string) => post('/api/quasar/links/check', { key }),
    async qsLink(key: string, secret: string) {
      const id = key.replace(/^a:/, ''), st = store(), ws = st.list().find((x: any) => x.id === st.cur())?.name ?? '';
      const { ok, b } = await post('/api/quasar/links', { key: secret, place: ws });
      if (!ok) { st.set((v: any) => ({ assets: v.assets.filter((x: any) => x.id !== id), teams: Object.fromEntries(Object.entries(v.teams ?? {}).map(([k, t]: any) => [k, { ...t, slots: t.slots.filter((s: any) => s.key !== key) }])) })); toast('เชื่อม Quasar ไม่สำเร็จ: ' + (b.say ?? 'ลองใหม่'), 'bad'); return; }
      patch(id, (x) => ({ ...x, qs: b.id, duty: b.role, prompt: b.role, can: b.can })); toast('เชื่อม ' + b.name + ' จาก Quasar แล้ว');
    },
    // เปิดแอปแล้วอัปเดตชื่อ หน้าที่ และความสามารถตามที่แก้ใน Lab
    async qsSync() {
      const st = store(); if (!(st?.get().assets ?? []).some((a: any) => a.qs)) return; const r = await fetch('/api/quasar/links', { cache: 'no-store' }).catch(() => null); if (!r?.ok) return; const { links } = await r.json();
      for (const a of st.get().assets.filter((x: any) => x.qs)) { const l = links.find((x: any) => x.id === a.qs), on = !!l?.live && l.active; if (l && (a.name !== l.name || a.duty !== l.role || JSON.stringify(a.can) !== JSON.stringify(l.can))) patch(a.id, (x) => ({ ...x, name: l.name, duty: l.role, prompt: l.role, can: l.can })); if (!on && a.qsOn !== false) note('Quasar: ' + a.name + (l?.live ? ' ปิดใช้งานอยู่' : ' ใช้ไม่ได้ key ถูกยกเลิกหรือหมดอายุ'), 'warn', 'Data'); if (a.qsOn !== on) patch(a.id, (x) => ({ ...x, qsOn: on })); }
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
