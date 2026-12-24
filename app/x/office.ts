// สะพานของออฟฟิศไป API จริง: ส่งครั้งเดียวต่อรหัสคำขอ รับผลต่อได้หลังรีเฟรช เปลี่ยนหน้า หรือเน็ตหลุด
// งานเป็นของห้องใน Workspace: ถ้าสมาชิกอีกคนสั่งไปแล้ว server คืนงานเดิม (job.id อาจไม่ใช่รหัสที่ส่งไป) และทุกคนรับผลได้
// หน้าจอถามด้วย take(): null = ยังไม่รู้ผล · ไม่มีผลที่แต่งขึ้น ถ้าไม่สำเร็จได้เหตุผลกลับไป
import { settleRooms, type Told } from './settle';
type Kind = 'task' | 'brief' | 'run' | 'meet';
export type Job = { id: string; by: string; at: number };
export type Res = { ok: boolean; data?: any; say?: string; need?: number; id: string; end?: number };
type Reply = { ok: boolean; net?: boolean; b: any };
type Deps = { link: (key: string) => string | undefined; store: () => any; tell: (t: Told) => void; api: (url: string, init?: any) => Promise<Reply>; why: (b: any) => string; refresh: () => void; knows: (key: string, max: number) => string; ws: () => string };
const wait = (ms: number) => new Promise((f) => setTimeout(f, ms));
export function office({ store, tell, api, why, refresh, knows, link, ws }: Deps) {
  const box = new Map<string, Res | null>(), job = new Map<string, Job>(), stop = new Set<string>(), ping = () => dispatchEvent(new Event('eco-office'));
  const put = (id: string, r: Res) => { box.set(id, r); stop.delete(id); refresh(); ping(); };
  const seen = (id: string, b: any) => { const j = { id: b.id, by: b.by, at: +new Date(b.at) }, o = job.get(id); if (b.id && (o?.id !== j.id || o?.at !== j.at)) { job.set(id, j); ping(); } if (b.stopping && !stop.has(id)) { stop.add(id); ping(); } };
  // งานในคิวใช้เวลาไม่กี่นาทีถึง 24 ชม. ถามถี่ช่วงแรก แล้วห่างขึ้น · งานตอบทันทีถามถี่
  async function watch(kind: Kind, id: string, space: string, key = id): Promise<Res> {
    for (let i = 0, lost = 0; ; i++) {
      const r = await api('/api/office/status?ws=' + encodeURIComponent(space) + '&id=' + key);
      if (r.ok) { lost = 0; seen(id, r.b); if (r.b.state === 'done') return { ok: true, data: r.b.data, id: r.b.id, ...(r.b.end ? { end: +new Date(r.b.end) } : {}) }; if (r.b.state !== 'run') return { ok: false, say: why(r.b), id: r.b.id }; }
      else if (['not_found', 'ws_unknown'].includes(r.b?.error) && ++lost > 2) return { ok: false, say: 'คำขอไปไม่ถึงระบบ ลองใหม่อีกครั้ง', id };
      await wait(lost ? 3000 : document.hidden ? 60_000 : kind !== 'run' ? 2500 : i < 6 ? 10_000 : 20_000);
    }
  }
  let busy = false;
  const self = {
    // เรียกทุกครั้งที่ข้อมูลเปลี่ยนหรือมีผลมาถึง ทุกหน้า
    settle() { const s = store(); if (!s || busy) return; busy = true; try { settleRooms(s, self as any, tell); } finally { busy = false; } },
    send(kind: Kind, id: string, body: any) {
      if (box.has(id)) return; box.set(id, null); const space = ws();
      const crew = body.agents, more = (kind === 'run' || kind === 'task') && crew ? { agents: crew.map((a: any) => ({ ...a, ...(link(a.key) ? { link: link(a.key) } : {}), knows: knows(a.key, Math.floor(6000 / Math.max(5, crew.length))) })) } : {};
      api('/api/office/' + kind, { json: { ws: space, ...body, ...more, requestId: id } }).then((r): Res | Promise<Res> => {
        if (!r.ok) return r.net || !(r.b?.error || r.b?.say) ? watch(kind, id, space) : { ok: false, say: why(r.b), id, ...(r.b?.need ? { need: r.b.need } : {}) };
        seen(id, r.b); return r.b.data ? { ok: true, data: r.b.data, id: r.b.id } : watch(kind, id, space, r.b.id);
      }).then((r) => put(id, r));
    },
    take(kind: Kind, id: string): Res | null { if (!box.has(id)) { box.set(id, null); watch(kind, id, ws()).then((r) => put(id, r)); } return box.get(id) ?? null; },
    // ใครเป็นคนสั่งจริงและเริ่มเมื่อไร ตามที่ server จด
    job: (id: string) => job.get(id) ?? null,
    stopping: (id: string) => stop.has(id),
    async cancel(id: string): Promise<string> { const r = await api('/api/office/cancel', { json: { ws: ws(), requestId: job.get(id)?.id ?? id } }); if (!r.ok) return why(r.b); seen(id, r.b); return ''; },
  };
  addEventListener('eco-office', () => self.settle()); return self;
}
