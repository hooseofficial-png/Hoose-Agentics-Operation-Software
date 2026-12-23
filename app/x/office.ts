// สะพานของออฟฟิศไป API จริง: ส่งครั้งเดียวต่อรหัสคำขอ รับผลต่อได้หลังรีเฟรช เปลี่ยนหน้า หรือเน็ตหลุด
// หน้าจอถามด้วย take(): null = ยังไม่รู้ผล · ไม่มีผลที่แต่งขึ้น ถ้าไม่สำเร็จได้เหตุผลกลับไป
type Kind = 'brief' | 'run' | 'meet';
export type Res = { ok: boolean; data?: any; say?: string };
type Reply = { ok: boolean; net?: boolean; b: any };
type Deps = { api: (url: string, init?: any) => Promise<Reply>; follow: (id: string, until: number) => Promise<Res>; why: (b: any) => string; refresh: () => void; knows: (key: string, max: number) => string; ws: () => string };
const wait = (ms: number) => new Promise((f) => setTimeout(f, ms));
export function office({ api, follow, why, refresh, knows, ws }: Deps) {
  const box = new Map<string, Res | null>(), stop = new Set<string>();
  const put = (id: string, r: Res) => { box.set(id, r); stop.delete(id); refresh(); dispatchEvent(new Event('eco-office')); };
  const seen = (id: string, b: any) => { if (b?.stopping && !stop.has(id)) { stop.add(id); dispatchEvent(new Event('eco-office')); } };
  // งานในคิวใช้เวลาไม่กี่นาทีถึง 24 ชม. ถามถี่ช่วงแรก แล้วห่างขึ้น
  async function watch(id: string): Promise<Res> {
    for (let i = 0, lost = 0; ; i++) {
      const r = await api('/api/office/status?id=' + id);
      if (r.ok) { lost = 0; if (r.b.state === 'done') return { ok: true, data: r.b.data }; if (r.b.state !== 'run') return { ok: false, say: why(r.b) }; seen(id, r.b); }
      else if (r.b?.error === 'not_found' && ++lost > 2) return { ok: false, say: 'คำขอไปไม่ถึงระบบ ลองใหม่อีกครั้ง' };
      await wait(lost ? 3000 : document.hidden ? 60_000 : i < 6 ? 10_000 : 20_000);
    }
  }
  const later = (kind: Kind, id: string) => kind === 'run' ? watch(id) : follow(id, Date.now() + 100_000);
  return {
    send(kind: Kind, id: string, body: any) {
      if (box.has(id)) return; box.set(id, null);
      const crew = body.agents, more = kind === 'run' && crew ? { agents: crew.map((a: any) => ({ ...a, knows: knows(a.key, Math.floor(6000 / Math.max(5, crew.length))) })) } : {};
      api('/api/office/' + kind, { json: { ws: ws(), ...body, ...more, requestId: id } })
        .then((r) => r.ok ? kind === 'run' ? watch(id) : { ok: true, data: r.b } : r.net || r.b?.error === 'duplicate' || !(r.b?.error || r.b?.say) ? later(kind, id) : { ok: false, say: why(r.b) }).then((r) => put(id, r));
    },
    take(kind: Kind, id: string): Res | null { if (!box.has(id)) { box.set(id, null); later(kind, id).then((r) => put(id, r)); } return box.get(id) ?? null; },
    stopping: (id: string) => stop.has(id),
    async cancel(id: string): Promise<string> { const r = await api('/api/office/cancel', { json: { requestId: id } }); if (!r.ok) return why(r.b); seen(id, r.b); return ''; },
  };
}
