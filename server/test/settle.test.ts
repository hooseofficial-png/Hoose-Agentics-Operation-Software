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
