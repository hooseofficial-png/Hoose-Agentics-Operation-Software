// รับผลงานของห้องจาก Claude ไปใส่ในงานที่รออยู่ · ทำงานทุกหน้า ไม่ต้องเปิดออฟฟิศค้างไว้
// งานเป็นของ Workspace: สมาชิกทุกคนรับผลได้ และรหัส คนสั่ง เวลา ใช้ค่าจาก server ทุกเครื่องจึงได้ข้อมูลเหมือนกัน ไม่ชนกันตอนซิงก์
type Res = { ok: boolean; data?: any; say?: string; id?: string; end?: number };
type Bridge = { take: (kind: 'brief' | 'run', id: string) => Res | null; job: (id: string) => { id: string; by: string; at: number } | null };
type Store = { get: () => any; set: (f: (v: any) => any) => void };
export type Told = { room: string; text: string; tone: 'ok' | 'wait' | 'bad'; done?: boolean };
const cut = (t: string, n: number) => t.length > n ? t.slice(0, n - 1) + '…' : t, GONE = 'ห้องที่ถูกลบ';
export const roomName = (v: any, id: string): string => (v.office?.maps ?? []).flatMap((m: any) => m.rooms ?? []).find((r: any) => r.id === id)?.name ?? GONE;
const patch = (s: Store, id: string, x: any) => s.set((v) => v.work?.[id] ? { work: { ...v.work, [id]: { ...v.work[id], ...x } } } : {});
// ไฟล์มาจากคำตอบของ Claude เท่านั้น · รหัสผูกกับคำขอ รับผลซ้ำก็ไม่เกิดไฟล์หรือผลงานซ้ำ
export function keep(s: Store, room: string, rq: string, ob: { text: string; date: string }, d: any, end?: number): number {
  const at = end ?? Date.now(), files = (d.files ?? []).map((f: any) => ({ name: String(f.name ?? ''), by: String(f.by ?? ''), body: String(f.text ?? '') })), folder = 'Objective ' + ob.date + ' · ' + cut(ob.text, 40);
  const list = [...files, ...(d.summary ? [{ name: 'สรุปของห้อง', by: 'ทีม', body: String(d.summary) }] : [])].map((f, i) => ({ id: rq + '-' + i, room, folder, at, ...f }));
  s.set((v) => {
    const old = v.rfiles ?? [], id = 'of-' + rq, body = files.map((f: any) => ({ t: f.name, p: f.body, who: f.by, ref: '' })), out: any = { rfiles: [...list.filter((f) => !old.some((x: any) => x.id === f.id)), ...old].slice(0, 300) };
    if (body.length && !v.assets.some((a: any) => a.id === id)) out.assets = [{ id, kind: 'template', name: cut(ob.text + ' · ' + roomName(v, room), 60), prompt: ob.text, parts: [], refs: [], outline: [], body, vers: [{ body, extra: [], refs: [], why: 'รอบแรก' }], cur: 0, ver: 1, gen: 1, client: '', folder: null, from: 'ออฟฟิศ', office: rq, ai: 'done', at }, ...v.assets];
    return out;
  });
  return list.length;
}
export function settleRooms(s: Store, b: Bridge, tell: (t: Told) => void) {
  const ob = s.get().office?.obj, mine = () => Object.entries<any>(s.get().work ?? {}).filter(([, x]) => ob && x.oid === ob.id && ['outline', 'run'].includes(x.phase) && x.rq);
  for (const [id, x] of mine()) { const j = b.job(x.rq); if (j && (j.id !== x.rq || j.by !== x.by || j.at !== x.at)) patch(s, id, { rq: j.id, by: j.by, at: j.at, n: Number(j.id.split('-').pop()) || x.n }); }
  for (const [id, x] of mine()) {
    const run = x.phase === 'run', r = b.take(run ? 'run' : 'brief', x.rq), room = roomName(s.get(), id); if (!r) continue;
    if (!r.ok) { patch(s, id, { phase: x.outline ? 'review' : 'fail', rq: '', err: r.say }); tell({ room, text: (run ? 'รันงานไม่สำเร็จ: ' : 'วางโครงไม่สำเร็จ: ') + r.say, tone: 'bad' }); }
    else if (run) { const n = keep(s, id, r.id ?? x.rq, ob, r.data, r.end); patch(s, id, { phase: 'done', rq: '', doneAt: r.end ?? x.at }); tell({ room, text: 'เสร็จแล้ว · เก็บ ' + n + ' ไฟล์ในแฟ้ม', tone: 'ok', done: true }); }
    else { patch(s, id, { phase: 'review', rq: '', outline: r.data }); tell({ room, text: 'วางโครงเสร็จ · รอคุณอ่านและอนุมัติ', tone: 'wait' }); }
  }
  for (const x of s.get().late ?? []) { const r = b.take('run', x.id); if (!r) continue; const room = roomName(s.get(), x.room); if (r.ok) keep(s, x.room, x.id, x, r.data, r.end); s.set((v) => ({ late: (v.late ?? []).filter((y: any) => y.id !== x.id) })); tell({ room, text: r.ok ? 'งานของ Objective ก่อนหน้าเสร็จแล้ว เก็บในแฟ้ม' : 'งานของ Objective ก่อนหน้าไม่สำเร็จ: ' + r.say, tone: r.ok ? 'ok' : 'bad' }); }
}
