// เจ้าชมพูบนหน้าจอ: ถาม แสดงคำตอบ ลงมือแก้ Workspace หลังคนกดอนุมัติ และตั้งสิทธิ์ View / Edit · ฝั่ง server อยู่ที่ server/src/pilot.ts
// คำตอบที่มาจากแอปที่เชื่อมไม่เก็บลงแชตของ Workspace เพราะสมาชิกคนอื่นเห็นแชตนี้ด้วย: เก็บแค่รหัสคำขอ แล้วคนที่ถามไปรับข้อความจาก server เอง
import { toast } from './fx';
type Res = { ok: boolean; data?: any; say?: string };
type Tools = { api: (url: string, init?: any) => Promise<{ ok: boolean; net?: boolean; b: any }>; ask: (id: string, body: any) => Promise<Res>; fix: (id: string, text: string) => void; rid: () => string; me: () => string; why: (b: any) => string };
type Msg = { me?: boolean; text?: string; rq?: string; by?: string; n?: number; ai?: number; acts?: any[] | null };
const store = () => (window as any).__hooseEco4, newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const card = (a: any) => a.title + (a.lines?.length ? '\n' + a.lines.join('\n') : '');

export function pilotUi({ api, ask, fix, rid, me, why }: Tools) {
  const seen = new Map<string, any>(), wake = () => dispatchEvent(new Event('eco-pilot'));
  // ข้อความที่แสดงในแชต · รับจาก server ครั้งเดียวต่อคำขอ
  function text(m: Msg): string {
    if (!m.rq) return m.text ?? ''; if (m.by !== me()) return 'คำตอบนี้มาจากแอปที่เพื่อนร่วมทีมเชื่อมไว้ เห็นได้เฉพาะคนที่ถาม';
    const d = seen.get(m.rq); if (d === undefined) { seen.set(m.rq, 'wait'); api('/api/ai?id=' + m.rq).then((r) => { seen.set(m.rq!, r.ok && r.b.data ? r.b.data : r.net ? undefined : 'gone'); if (!r.net) wake(); }); return 'กำลังเปิดคำตอบ…'; }
    if (d === 'wait') return 'กำลังเปิดคำตอบ…'; if (d === 'gone') return 'คำตอบนี้เก็บไว้ 7 วันและหมดอายุแล้ว ถามใหม่ได้เลย';
    return m.n === undefined ? d.say : d.acts?.[m.n] ? card(d.acts[m.n]) : '';
  }
  // แก้ผ่าน Store เหมือนที่คนแก้เอง จึงผ่านการซิงก์และรวมงานชุดเดียวกัน · ของที่หายไประหว่างรออนุมัติต้องบอก ไม่ใช่เงียบ
  function apply(o: any): { say: string; page?: string } {
    const v = store().get(), org = v.org ?? { nodes: [], links: [] }, nodes: any[] = org.nodes ?? [], at = { x: 32, y: Math.max(-104, ...nodes.map((n) => n.y ?? 0)) + 136 }, id = newId(), gone = { say: 'ของที่จะแก้ไม่อยู่ใน Workspace แล้ว จึงยังไม่ได้แก้' };
    const setOrg = (x: any, more: any = {}) => store().set((w: any) => ({ org: { ...w.org, ...x(w.org), edited: Date.now() }, ...(typeof more === 'function' ? more(w) : more) })), add = (n: any, more?: any) => setOrg((g: any) => ({ nodes: [...(g.nodes ?? []), { ...n, id, ...at }] }), more);
    const node = nodes.find((n) => n.id === o.id), asset = (v.assets ?? []).find((a: any) => a.id === o.id), setAsset = (x: any) => store().set((w: any) => ({ assets: w.assets.map((a: any) => a.id === o.id ? { ...a, ...x } : a) }));
    switch (o.op) {
      case 'add_box': add({ name: o.name, roles: [], ...(o.text ? { text: o.text } : {}) }); return { say: 'เพิ่มกล่อง “' + o.name + '” แล้ว', page: 'Structure' };
      case 'add_text': add({ memo: true, name: o.text, roles: [] }); return { say: 'วางข้อความในโครงสร้างแล้ว', page: 'Structure' };
      case 'add_team': { const slots = ['หัวหน้า', 'สมาชิก'].map((role, i) => ({ id: id + i, role, key: '' })); add({ team: id }, (w: any) => ({ teams: { ...w.teams, [id]: { id, name: o.name, goal: '', slots, lead: slots[0].id, runs: 0 } } })); return { say: 'เพิ่มทีม “' + o.name + '” แล้ว · ใส่ Agent ในทีมได้ที่โครงสร้าง', page: 'Structure' }; }
      case 'edit_box': if (!node) return gone; setOrg((g: any) => ({ nodes: g.nodes.map((n: any) => n.id === o.id ? { ...n, ...(node.memo ? { name: o.text ?? o.name } : { ...(o.name ? { name: o.name } : {}), ...(o.text ? { text: o.text } : {}) }) } : n) })); return { say: 'แก้กล่องแล้ว', page: 'Structure' };
      case 'link': { if (!node || !nodes.some((n) => n.id === o.to)) return gone; const next = (x: string) => (org.links ?? []).filter((l: any) => l.a === x && l.t !== 'work').map((l: any) => l.b), reach = (x: string, done = new Set<string>()): boolean => x === o.id || (!done.has(x) && (done.add(x), next(x).some((y: string) => reach(y, done)))); if (reach(o.to)) return { say: 'โยงแบบนี้จะวนกลับมาที่เดิม จึงยังไม่ได้โยง' }; setOrg((g: any) => ({ links: [...(g.links ?? []), { a: o.id, b: o.to, t: 'up' }] })); return { say: 'โยงลูกศรแล้ว', page: 'Structure' }; }
      case 'edit_agent': if (!asset) return gone; setAsset({ ...(o.name ? { name: o.name } : {}), ...(o.text ? { prompt: o.text } : {}) }); return { say: 'แก้ Agent แล้ว', page: 'Data' };
      case 'rename_item': if (!asset) return gone; setAsset({ name: o.name }); return { say: 'เปลี่ยนชื่อเป็น “' + o.name + '” แล้ว', page: 'Library' };
      case 'fix_item': if (!asset) return gone; if (asset.ai === 'run') return { say: 'ชิ้นนี้มีงาน Claude ทำอยู่ รอให้เสร็จก่อนแล้วสั่งใหม่' }; fix(o.id, o.text); return { say: 'ส่งให้ Claude แก้แล้ว ผลจะขึ้นใน Library', page: 'Library' };
      case 'client_note': if (!(v.folders ?? []).some((f: any) => f.id === o.id)) return gone; store().set((w: any) => ({ sources: [{ id, kind: 'note', name: o.text.split('\n')[0].slice(0, 60), info: 'โน้ต', text: o.text, client: o.id, part: 'อื่น ๆ', at: Date.now() }, ...(w.sources ?? [])] })); return { say: 'เพิ่มโน้ตในแฟ้มลูกค้าแล้ว', page: 'Library' };
    }
    return { say: 'หน้านี้ยังไม่รู้จักคำสั่งนี้ โหลดหน้าใหม่แล้วสั่งอีกครั้ง' };
  }
  return {
    text, mine: (m: Msg) => !m.rq || m.by === me(),
    async ask(q: string, page: string, crew: any[], reply: (msgs: Msg[], go?: string) => void) {
      const st = store(), ws = st.cur(), history = (st.get().chat?.msgs ?? []).slice(-9, -1).filter((m: Msg) => m.me || m.by === undefined || m.by === me()).map((m: Msg) => ({ me: !!m.me, text: text(m) })), id = rid();
      // เจ้าชมพูอ่านจาก server จึงต้องบันทึกสิ่งที่เพิ่งแก้ให้ถึงก่อน
      await (window as any).__ecoFlush?.(); const r = await ask(id, { action: 'pilot', ws, text: q, page, crew, history });
      if (store().cur() !== ws) return reply([]); if (!r.ok) return reply([{ me: false, text: r.say }]);
      const d = r.data, hide = !!d.apps?.length; if (hide) seen.set(id, d);
      reply([{ me: false, ai: 1, ...(hide ? { rq: id, by: me() } : { text: d.say }) }, ...(d.acts ?? []).map((a: any, n: number) => ({ me: false, ...(hide ? { rq: id, by: me(), n } : { text: card(a) }), acts: [{ t: 'อนุมัติ', do: 'yes', id: a.id }, { t: 'ไม่ทำ', do: 'no', id: a.id }] }))], d.acts?.length ? undefined : d.go);
    },
    async decide(id: string, yes: boolean): Promise<{ say: string; page?: string }> {
      const r = await api('/api/pilot/' + id, { json: { do: yes ? 'ok' : 'no' } }); if (!r.ok) return { say: r.net ? 'เน็ตหลุดก่อนรู้ผล ตรวจดูก่อนสั่งซ้ำ' : why(r.b) }; return r.b.op ? apply(r.b.op) : { say: r.b.say };
    },
    // สิทธิ์: null = โหลดไม่สำเร็จ
    async access() { const r = await api('/api/pilot?ws=' + encodeURIComponent(store().cur())); return r.ok ? r.b : { err: why(r.b) }; },
    async setAccess(app: string, access: string) { const r = app ? await api('/api/sources/' + app, { method: 'PATCH', json: { access } }) : await api('/api/pilot', { method: 'PATCH', json: { ws: store().cur(), access } }); if (!r.ok) toast(why(r.b), 'bad'); return r.ok; },
  };
}
