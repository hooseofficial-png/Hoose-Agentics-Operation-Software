// รับผลงานของห้องได้จากทุกหน้า (app/x/settle.ts) โดยไม่ซ้ำและไม่แต่งผล
import test from 'node:test';
import assert from 'node:assert/strict';
import { settleRooms, type Told } from '../../app/x/settle.ts';
const make = (work: any, more: any = {}) => { let v: any = { assets: [], office: { obj: { id: 'o1', text: 'เปิดร้าน', date: '23 ธ.ค.' }, maps: [{ rooms: [{ id: 'mkt', name: 'Marketing' }] }] }, work, ...more }; return { get: () => v, set: (f: any) => { v = { ...v, ...f(v) }; } }; };
const go = (s: any, res: any, job: any = null) => { const said: Told[] = []; settleRooms(s, { take: (_k, id) => typeof res === 'function' ? res(id) : res, job: () => job }, (t) => said.push(t)); return said; };
const RUN = { oid: 'o1', phase: 'run', rq: 'r1-2', by: 'a', at: 5, outline: { steps: [] } }, DATA = { summary: 'สรุป', files: [{ name: 'แผน', by: 'เอ', text: 'เนื้อหา' }] };
test('งานเสร็จ: เข้าแฟ้มและ Library ครั้งเดียว แม้รับผลซ้ำ', () => {
  const s = make({ mkt: RUN }), said = go(s, { ok: true, data: DATA, id: 'r1-2', end: 99 }); assert.equal(said[0].done, true); assert.deepEqual([s.get().work.mkt.phase, s.get().work.mkt.doneAt, s.get().rfiles.length, s.get().assets.length], ['done', 99, 2, 1]); assert.equal(s.get().assets[0].name, 'เปิดร้าน · Marketing'); assert.equal(s.get().assets[0].body[0].p, 'เนื้อหา');
  s.set((v: any) => ({ work: { mkt: RUN } })); go(s, { ok: true, data: DATA, id: 'r1-2', end: 99 }); assert.deepEqual([s.get().rfiles.length, s.get().assets.length], [2, 1]);
});
test('ยังไม่รู้ผล = ไม่เปลี่ยนอะไร · ไม่สำเร็จ = เหตุผลจริงและไม่มีไฟล์', () => {
  const s = make({ mkt: RUN }), before = JSON.stringify(s.get()); assert.equal(go(s, null).length, 0); assert.equal(JSON.stringify(s.get()), before); go(s, { ok: false, say: 'ต่อ Claude ไม่ได้' }); assert.deepEqual([s.get().work.mkt.phase, s.get().work.mkt.err, s.get().rfiles, s.get().assets.length], ['review', 'ต่อ Claude ไม่ได้', undefined, 0]);
  const b = make({ mkt: { ...RUN, phase: 'outline', outline: undefined } }); go(b, { ok: false, say: 'x' }); assert.equal(b.get().work.mkt.phase, 'fail');
});
test('ห้องของ Objective อื่นไม่ถูกแตะ · งานที่ค้างจาก Objective ก่อนยังเข้าแฟ้มพร้อมชื่อเดิม · ใช้คนสั่งและเวลาจาก server', () => {
  const s = make({ mkt: { ...RUN, oid: 'o0' } }); assert.equal(go(s, { ok: true, data: DATA }).length, 0); assert.equal(s.get().work.mkt.phase, 'run');
  const l = make({}, { late: [{ id: 'r0-1', room: 'mkt', text: 'งานเก่า', date: '22 ธ.ค.' }] }); go(l, { ok: true, data: DATA, end: 7 }); assert.deepEqual([l.get().late.length, l.get().assets[0].name, l.get().rfiles[0].folder], [0, 'งานเก่า · Marketing', 'Objective 22 ธ.ค. · งานเก่า']);
  const j = make({ mkt: RUN }); go(j, null, { id: 'r1-3', by: 'b', at: 9 }); assert.deepEqual([j.get().work.mkt.rq, j.get().work.mkt.by, j.get().work.mkt.at, j.get().work.mkt.n], ['r1-3', 'b', 9, 3]);
});
// ---- O-02.1: งานที่สั่ง ไม่ขึ้นกับ Objective
const TASK = { oid: 't1', room: 'mkt', text: 'เขียนโพสต์', date: '24 ธ.ค.', phase: 'outline', n: 1, plans: 0, rq: 'bt1-1', by: 'a', at: 5, files: [{ name: 'a.txt', text: 'ยาว' }] }, PLAN = { summary: 's', steps: ['1'], assign: [] };
test('งานที่สั่ง: ข้อมูลพอแล้วตามไปรับผลของงานจริง · ไม่มี Objective ก็ทำได้ · เสร็จแล้วเก็บเข้าแฟ้มตามงาน', () => {
  const s = make({ t1: TASK }, { office: { obj: null, maps: [{ rooms: [{ id: 'mkt', name: 'Marketing' }] }] } });
  go(s, (id: string) => id === 'bt1-1' ? { ok: true, data: { ...PLAN, ctas: [] }, id } : null); assert.deepEqual([s.get().work.t1.phase, s.get().work.t1.rq, s.get().work.t1.plans], ['run', 'rt1-1', 1]);
  go(s, { ok: true, data: DATA, id: 'rt1-1', end: 9 }); const w = s.get().work.t1; assert.deepEqual([w.phase, w.out, w.files], ['done', 'rt1-1', [{ name: 'a.txt' }]]); assert.equal(s.get().rfiles[0].folder, 'งาน 24 ธ.ค. · เขียนโพสต์'); assert.equal(s.get().assets[0].name, 'เขียนโพสต์ · Marketing');
  const before = JSON.stringify(s.get()); assert.equal(go(s, { ok: true, data: DATA }).length, 0, 'เสร็จแล้วไม่ถามอะไรซ้ำ'); assert.equal(JSON.stringify(s.get()), before);
});
test('งานที่สั่ง: ข้อมูลไม่พอหยุดรอคำตอบ ไม่มีคำขอใหม่ · ไม่สำเร็จไม่กลายเป็นงานรออนุมัติ', () => {
  const s = make({ t1: TASK }); const said = go(s, { ok: true, data: { ...PLAN, ctas: ['ส่งเป็นอะไร'] } }); assert.deepEqual([s.get().work.t1.phase, s.get().work.t1.rq, said[0].tone], ['ask', '', 'wait']); let n = 0; go(s, () => { n++; return null; }); assert.equal(n, 0);
  const f = make({ t1: { ...TASK, phase: 'run', rq: 'rt1-1', outline: PLAN } }); go(f, { ok: false, say: 'เกินเพดาน', need: 20 }); assert.deepEqual([f.get().work.t1.phase, f.get().work.t1.need, f.get().assets.length], ['fail', 20, 0]);
});
test('เปลี่ยนหรือปิด Objective ระหว่างทำงาน: งานเดิมยังได้ผลในชื่อคำสั่งเดิม · งานแบบเดิมไม่ข้ามการอนุมัติ', () => {
  const s = make({ t1: { ...TASK, phase: 'run', rq: 'rt1-1' }, mkt: { ...RUN, oid: 'o0', room: 'mkt', text: 'เป้าเก่า', date: '22 ธ.ค.' } }); go(s, (id: string) => ({ ok: true, data: DATA, id })); assert.deepEqual([s.get().work.t1.phase, s.get().work.mkt.phase], ['done', 'done']);
  assert.deepEqual(s.get().assets.map((a: any) => a.name).sort(), ['เขียนโพสต์ · Marketing', 'เป้าเก่า · Marketing']); assert.ok(s.get().rfiles.some((f: any) => f.folder === 'Objective 22 ธ.ค. · เป้าเก่า'));
  const o = make({ mkt: { ...RUN, oid: 'o0', phase: 'outline', rq: 'bo0-mkt-1', room: 'mkt', text: 'เป้าเก่า', date: 'x' } }); go(o, { ok: true, data: { ...PLAN, ctas: [] } }); assert.equal(o.get().work.mkt.phase, 'review');
});
