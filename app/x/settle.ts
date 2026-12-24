// รับผลงานของห้องจาก Claude ไปใส่ในงานที่รออยู่ · ทำงานทุกหน้า ไม่ต้องเปิดออฟฟิศค้างไว้
// งานเป็นของ Workspace: สมาชิกทุกคนรับผลได้ และรหัส คนสั่ง เวลา ใช้ค่าจาก server ทุกเครื่องจึงได้ข้อมูลเหมือนกัน ไม่ชนกันตอนซิงก์
type Res = { ok: boolean; data?: any; say?: string; need?: number; id?: string; end?: number };
type Bridge = { take: (kind: 'brief' | 'run', id: string) => Res | null; job: (id: string) => { id: string; by: string; at: number } | null };
type Store = { get: () => any; set: (f: (v: any) => any) => void };
export type Told = { room: string; text: string; tone: 'ok' | 'wait' | 'bad'; done?: boolean; solo?: boolean };
const cut = (t: string, n: number) => t.length > n ? t.slice(0, n - 1) + '…' : t, GONE = 'ห้องที่ถูกลบ';
export const roomName = (v: any, id: string): string => (v.office?.maps ?? []).flatMap((m: any) => m.rooms ?? []).find((r: any) => r.id === id)?.name ?? GONE;
const patch = (s: Store, id: string, x: any) => s.set((v) => v.work?.[id] ? { work: { ...v.work, [id]: { ...v.work[id], ...x } } } : {});
// งานที่สั่ง (O-02.1): ใช้รหัสงานเป็นชื่อช่อง มีคำสั่งและห้องอยู่ในตัว ไม่ขึ้นกับ Objective · ที่เหลือคืองานแบบเดิมที่ผูกกับ Objective
export const isTask = (id: string, x: any): boolean => !!x?.room && x.oid === id;
type From = { text: string; date: string; name?: string; task?: boolean };
// ไฟล์มาจากคำตอบของ Claude เท่านั้น · รหัสผูกกับคำขอ รับผลซ้ำก็ไม่เกิดไฟล์หรือผลงานซ้ำ
export function keep(s: Store, room: string, rq: string, ob: From, d: any, end?: number): number {
  const at = end ?? Date.now(), files = (d.files ?? []).map((f: any) => ({ name: String(f.name ?? ''), by: String(f.by ?? ''), body: String(f.text ?? '') })), folder = (ob.task ? 'งาน ' : 'Objective ') + ob.date + ' · ' + cut(ob.text, 40);
  const list = [...files, ...(d.summary ? [{ name: ob.name ? 'สรุปงาน' : 'สรุปของห้อง', by: ob.name ?? 'ทีม', body: String(d.summary) }] : [])].map((f, i) => ({ id: rq + '-' + i, room, folder, at, ...f }));
  s.set((v) => {
    const old = v.rfiles ?? [], id = 'of-' + rq, body = files.map((f: any) => ({ t: f.name, p: f.body, who: f.by, ref: '' })), out: any = { rfiles: [...list.filter((f) => !old.some((x: any) => x.id === f.id)), ...old].slice(0, 300) };
    if (body.length && !v.assets.some((a: any) => a.id === id)) out.assets = [{ id, kind: 'template', name: cut(ob.text + ' · ' + (ob.name ?? roomName(v, room)), 60), prompt: ob.text, parts: [], refs: [], outline: [], body, vers: [{ body, extra: [], refs: [], why: 'รอบแรก' }], cur: 0, ver: 1, gen: 1, client: '', folder: null, from: 'ออฟฟิศ', office: rq, ai: 'done', at }, ...v.assets];
    return out;
  });
  return list.length;
}
export function settleRooms(s: Store, b: Bridge, tell: (t: Told) => void) {
  const ob = s.get().office?.obj, mine = () => Object.entries<any>(s.get().work ?? {}).filter(([, x]) => x && (x.room || (ob && x.oid === ob.id)) && ['outline', 'run'].includes(x.phase) && x.rq);
  for (const [id, x] of mine()) { const j = b.job(x.rq); if (j && (j.id !== x.rq || j.by !== x.by || j.at !== x.at)) patch(s, id, { rq: j.id, by: j.by, at: j.at, n: Number(j.id.split('-').pop()) || x.n }); }
  for (const [id, x] of mine()) {
    const run = x.phase === 'run', r = b.take(run ? 'run' : 'brief', x.rq), task = isTask(id, x), rid = x.room ?? id, room = x.name ?? roomName(s.get(), rid), at = { room, ...(x.name ? { solo: true } : {}) }; if (!r) continue;
    if (!r.ok) { patch(s, id, { phase: x.outline && !task ? 'review' : 'fail', rq: '', err: r.say, ...(r.need ? { need: r.need } : {}) }); tell({ ...at, text: (run ? 'รันงานไม่สำเร็จ: ' : 'วางแผนไม่สำเร็จ: ') + r.say, tone: 'bad' }); }
    // เสร็จแล้วไม่ต้องเก็บเนื้อไฟล์แนบไว้ใน Workspace อีก เหลือชื่อไว้ดูย้อนหลัง
    else if (run) { const n = keep(s, rid, r.id ?? x.rq, x.room ? { text: x.text, date: x.date, name: x.name, task } : ob, r.data, r.end); patch(s, id, { phase: 'done', rq: '', doneAt: r.end ?? x.at, ...(task ? { files: (x.files ?? []).map((f: any) => ({ name: f.name })), out: r.id ?? x.rq } : {}) }); tell({ ...at, text: 'เสร็จแล้ว · เก็บ ' + n + ' ไฟล์ในแฟ้ม', tone: 'ok', done: true }); }
    else if (task) {
      const ask = (r.data?.ctas ?? []).length > 0, plans = (x.plans ?? 0) + 1;
      // ข้อมูลพอ: server เริ่มงานต่อเองด้วยรหัสคู่กัน (b… → r…) หน้าจอแค่ตามไปรับผล
      patch(s, id, ask ? { phase: 'ask', rq: '', outline: r.data, plans } : { phase: 'run', rq: 'r' + String(r.id ?? x.rq).slice(1), outline: r.data, plans });
      tell(ask ? { ...at, text: 'มีคำถามก่อนเริ่มงาน “' + cut(x.text, 40) + '”', tone: 'wait' } : { ...at, text: 'เริ่มทำ “' + cut(x.text, 40) + '” แล้ว', tone: 'ok' });
    }
    else { patch(s, id, { phase: 'review', rq: '', outline: r.data }); tell({ room, text: 'วางโครงเสร็จ · รอคุณอ่านและอนุมัติ', tone: 'wait' }); }
  }
  for (const x of s.get().late ?? []) { const r = b.take('run', x.id); if (!r) continue; const room = roomName(s.get(), x.room); if (r.ok) keep(s, x.room, x.id, x, r.data, r.end); s.set((v) => ({ late: (v.late ?? []).filter((y: any) => y.id !== x.id) })); tell({ room, text: r.ok ? 'งานของ Objective ก่อนหน้าเสร็จแล้ว เก็บในแฟ้ม' : 'งานของ Objective ก่อนหน้าไม่สำเร็จ: ' + r.say, tone: r.ok ? 'ok' : 'bad' }); }
}
