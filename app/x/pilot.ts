// เจ้าชมพูบนหน้าจอ: ถาม แสดงคำตอบ ลงมือแก้ Workspace หลังคนกดอนุมัติ และตั้งสิทธิ์ View / Edit · ฝั่ง server อยู่ที่ server/src/pilot.ts
// คำตอบที่มาจากแอปที่เชื่อมไม่เก็บลงแชตของ Workspace เพราะสมาชิกคนอื่นเห็นแชตนี้ด้วย: เก็บแค่รหัสคำขอ แล้วคนที่ถามไปรับข้อความจาก server เอง
import { toast } from './fx';
type Res = { ok: boolean; data?: any; say?: string };
type Tools = { api: (url: string, init?: any) => Promise<{ ok: boolean; net?: boolean; b: any }>; ask: (id: string, body: any) => Promise<Res>; fix: (id: string, text: string) => void; rid: () => string; me: () => string; why: (b: any) => string };
type Msg = { me?: boolean; text?: string; rq?: string; by?: string; n?: number; ai?: number; acts?: any[] | null };
const store = () => (window as any).__hooseEco4;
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
  // แก้ผ่าน Store เหมือนที่คนแก้เอง จึงผ่านการซิงก์และรวมงานชุดเดียวกัน · แก้เฉพาะ Workspace ของการ์ด (ws)
  // key = รหัสการ์ด ใช้เป็นรหัสของที่เพิ่ม กดซ้ำจึงไม่เกิดของซ้ำ · was = ค่าตอนเสนอ ถ้ามีคนแก้ไปแล้วต้องไม่ทับ
  function apply(o: any, ws: string, key: string): { say: string; page?: string; keep?: boolean } {
    const v = store().all()[ws]; if (!v) return { say: 'ไม่พบ Workspace ของรายการนี้ในเครื่อง โหลดหน้าใหม่แล้วกดอีกครั้ง', keep: true };
    const org = v.org ?? { nodes: [], links: [] }, nodes: any[] = org.nodes ?? [], at = { x: 32, y: Math.max(-104, ...nodes.map((n) => n.y ?? 0)) + 136 }, gone = { say: 'ของที่จะแก้ไม่อยู่ใน Workspace แล้ว จึงยังไม่ได้แก้' }, moved = { say: 'มีคนแก้ชิ้นนี้หลังจากที่เสนอ จึงยังไม่ได้แก้ สั่งใหม่อีกครั้งได้เลย' };
    const put = (f: (w: any) => any) => store().put(ws, f), setOrg = (x: any, more: any = {}) => put((w: any) => ({ org: { ...w.org, ...x(w.org), edited: Date.now() }, ...(typeof more === 'function' ? more(w) : more) }));
    const add = (n: any, more?: any) => { if (!nodes.some((x) => x.id === key)) setOrg((g: any) => ({ nodes: [...(g.nodes ?? []), { ...n, id: key, ...at }] }), more); };
    const node = nodes.find((n) => n.id === o.id), asset = (v.assets ?? []).find((a: any) => a.id === o.id), setAsset = (x: any) => put((w: any) => ({ assets: w.assets.map((a: any) => a.id === o.id ? { ...a, ...x } : a) }));
    // ตรงกับที่ขอแล้ว = กดซ้ำ ผ่านได้ · ไม่ตรงกับตอนเสนอ = มีคนแก้
    const stale = (now: any, to: any) => Object.keys(to).some((k) => (now[k] ?? '') !== to[k]) && Object.keys(o.was ?? {}).some((k) => (now[k] ?? '') !== o.was[k]);
    switch (o.op) {
      case 'add_box': add({ name: o.name, roles: [], ...(o.text ? { text: o.text } : {}) }); return { say: 'เพิ่มกล่อง “' + o.name + '” แล้ว', page: 'Structure' };
      case 'add_text': add({ memo: true, name: o.text, roles: [] }); return { say: 'วางข้อความในโครงสร้างแล้ว', page: 'Structure' };
      case 'add_team': { const slots = ['หัวหน้า', 'สมาชิก'].map((role, i) => ({ id: key + i, role, key: '' })); add({ team: key }, (w: any) => ({ teams: { ...w.teams, [key]: { id: key, name: o.name, goal: '', slots, lead: slots[0].id, runs: 0 } } })); return { say: 'เพิ่มทีม “' + o.name + '” แล้ว · ใส่ Agent ในทีมได้ที่โครงสร้าง', page: 'Structure' }; }
      case 'edit_box': { if (!node) return gone; const to = node.memo ? { name: o.text ?? o.name } : { ...(o.name ? { name: o.name } : {}), ...(o.text ? { text: o.text } : {}) }; if (stale(node, to)) return moved; setOrg((g: any) => ({ nodes: g.nodes.map((n: any) => n.id === o.id ? { ...n, ...to } : n) })); return { say: 'แก้กล่องแล้ว', page: 'Structure' }; }
      case 'link': {
        if (!node || !nodes.some((n) => n.id === o.to)) return gone; const links: any[] = org.links ?? [], done = { say: 'โยงลูกศรแล้ว', page: 'Structure' }; if (links.some((l) => l.a === o.id && l.b === o.to)) return done;
        const next = (x: string) => links.filter((l) => l.a === x && l.t !== 'work').map((l) => l.b), reach = (x: string, seen = new Set<string>()): boolean => x === o.id || (!seen.has(x) && (seen.add(x), next(x).some((y: string) => reach(y, seen)))); if (reach(o.to)) return { say: 'โยงแบบนี้จะวนกลับมาที่เดิม จึงยังไม่ได้โยง' };
        setOrg((g: any) => ({ links: [...(g.links ?? []), { a: o.id, b: o.to, t: 'up' }] })); return done;
      }
      case 'edit_agent': { if (!asset) return gone; const to = { ...(o.name ? { name: o.name } : {}), ...(o.text ? { prompt: o.text } : {}) }; if (stale(asset, to)) return moved; setAsset(to); return { say: 'แก้ Agent แล้ว', page: 'Data' }; }
      case 'rename_item': if (!asset) return gone; if (stale(asset, { name: o.name })) return moved; setAsset({ name: o.name }); return { say: 'เปลี่ยนชื่อเป็น “' + o.name + '” แล้ว', page: 'Library' };
      case 'fix_item': {
        const done = { say: 'ส่งให้ Claude แก้แล้ว ผลจะขึ้นใน Library', page: 'Library' }; if (!asset) return gone; if (asset.pilot === key) return done;
        if (store().cur() !== ws) return { say: 'เปิด Workspace นี้ไว้แล้วกดอนุมัติอีกครั้ง เพื่อให้ Claude อ่านข้อมูลถูกที่', keep: true }; if (asset.ai === 'run') return { say: 'ชิ้นนี้มีงาน Claude ทำอยู่ รอให้เสร็จก่อนแล้วกดอนุมัติอีกครั้ง', keep: true };
        setAsset({ pilot: key }); fix(o.id, o.text); return done;
      }
      case 'client_note': if (!(v.folders ?? []).some((f: any) => f.id === o.id)) return gone; if (!(v.sources ?? []).some((s: any) => s.id === key)) put((w: any) => ({ sources: [{ id: key, kind: 'note', name: o.text.split('\n')[0].slice(0, 60), info: 'โน้ต', text: o.text, client: o.id, part: 'อื่น ๆ', at: Date.now() }, ...(w.sources ?? [])] })); return { say: 'เพิ่มโน้ตในแฟ้มลูกค้าแล้ว', page: 'Library' };
    }
    return { say: 'หน้านี้ยังไม่รู้จักคำสั่งนี้ โหลดหน้าใหม่แล้วกดอีกครั้ง', keep: true };
  }
  return {
    text, mine: (m: Msg) => !m.rq || m.by === me(),
    async ask(q: string, page: string, crew: any[], reply: (msgs: Msg[], go?: string) => void) {
      const st = store(), ws = st.cur(), history = (st.get().chat?.msgs ?? []).slice(-9, -1).filter((m: Msg) => m.me || m.by === undefined || m.by === me()).map((m: Msg) => ({ me: !!m.me, text: text(m) })), id = rid();
      // เจ้าชมพูอ่านจาก server จึงต้องบันทึกสิ่งที่เพิ่งแก้ให้ถึงก่อน
      await (window as any).__ecoFlush?.(); const r = await ask(id, { action: 'pilot', ws, text: q, page, crew, history });
      if (!r.ok) return reply([{ me: false, text: r.say }]);
      const d = r.data, hide = !!d.apps?.length; if (hide) seen.set(id, d);
      reply([{ me: false, ai: 1, ...(hide ? { rq: id, by: me() } : { text: d.say }) }, ...(d.acts ?? []).map((a: any, n: number) => ({ me: false, ...(hide ? { rq: id, by: me(), n } : { text: card(a) }), acts: [{ t: 'อนุมัติ', do: 'yes', id: a.id }, { t: 'ไม่ทำ', do: 'no', id: a.id }] }))], d.acts?.length ? undefined : d.go);
    },
    // keep = ยังไม่รู้ผลแน่นอน การ์ดต้องอยู่ให้กดซ้ำ
    async decide(id: string, yes: boolean, ws: string): Promise<{ say: string; page?: string; keep?: boolean }> {
      const send = (act: string) => api('/api/pilot/' + id, { json: { do: act, ws } }), r = await send(yes ? 'ok' : 'no');
      if (!r.ok) return r.net ? { say: 'เน็ตหลุดก่อนรู้ผล กดอีกครั้งได้ ระบบจะไม่ทำซ้ำ', keep: true } : { say: why(r.b), keep: !['decided', 'old', 'not_found', 'app'].includes(r.b?.error) };
      if (!r.b.op) return { say: r.b.say };
      const x = apply(r.b.op, ws, id); if (x.keep) return x; if (!x.page) { await send('lost'); return x; }
      const saved = await (window as any).__ecoFlush?.() && await send('saved'); return saved && saved.ok ? x : { say: 'แก้ในเครื่องนี้แล้ว แต่ยังยืนยันการบันทึกไม่ได้ กดอนุมัติอีกครั้งเมื่อเน็ตพร้อม จะไม่เกิดของซ้ำ', keep: true };
    },
    // สิทธิ์: null = โหลดไม่สำเร็จ
    async access() { const r = await api('/api/pilot?ws=' + encodeURIComponent(store().cur())); return r.ok ? r.b : { err: why(r.b) }; },
    async setAccess(app: string, access: string) { const r = app ? await api('/api/sources/' + app, { method: 'PATCH', json: { access } }) : await api('/api/pilot', { method: 'PATCH', json: { ws: store().cur(), access } }); if (!r.ok) toast(why(r.b), 'bad'); return r.ok; },
  };
}
