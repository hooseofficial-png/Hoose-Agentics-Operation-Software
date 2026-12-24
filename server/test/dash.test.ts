// แดชบอร์ด Overview ที่ผู้ใช้จัดเอง (design/prototype/Main.dc.html): กล่องไม่ทับกัน ข้อมูลที่เก็บไว้ผิดรูปไม่ทำให้หน้าพัง
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AUTO } from '../../lib/merge.ts';
const html = readFileSync(new URL('../../design/prototype/Main.dc.html', import.meta.url), 'utf8'), code = html.slice(html.indexOf('// ---- Overview grid'), html.indexOf('class Component extends DCLogic'));
const { SRCS, VIS, LAYS, HOME, settle, place, arrange, pour, readDash } = new Function('let n = 0; const newId = () => "n" + n++;\n' + code + '\nreturn { SRCS, VIS, LAYS, HOME, settle, place, arrange, pour, readDash };')();
type T = { id: string; src: string; vis: string; x: number; y: number; w: number; h: number; auto: boolean; name?: string };
const good = (l: T[]) => { for (const a of l) { assert.ok(a.x >= 0 && a.x + a.w <= 12 && a.y >= 0 && a.w >= 2 && a.h >= 4, JSON.stringify(a)); for (const b of l) if (a !== b) assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h), a.id + ' ทับ ' + b.id); } };
const get = (l: T[], id: string) => l.find((t) => t.id === id)!;
test('ค่าเริ่มต้น: สถานะระบบมาก่อน แล้ว Subscription · ทุกข้อมูลมีรูปแบบที่วาดได้', () => {
  const l: T[] = HOME(); good(l); assert.deepEqual([...l].sort((a, b) => a.y - b.y || a.x - b.x).slice(0, 3).map((t) => t.src), ['chiefs', 'outs', 'apps']);
  for (const [k, s] of Object.entries<any>(SRCS)) { assert.ok(s.vis.length && s.vis.every((v: string) => VIS[v]), k); for (const v of s.vis) { const kind = s.own ? k : v === 'card' ? k : v; assert.ok(html.includes('{{w.is.' + kind + '}}'), k + ' ไม่มีหน้าตา ' + kind); } } assert.ok(AUTO.has('dash'));
});
test('ลากและปรับขนาดแบบสุ่ม 3,000 ครั้ง กล่องไม่ทับกัน ไม่หาย ไม่หลุดขอบ', () => {
  let l: T[] = HOME(), k = 7; const r = (n: number) => (k = (k * 48271) % 2147483647) % n;
  for (let i = 0; i < 3000; i++) { const t = l[r(l.length)]; l = place(l, t.id, r(2) ? { x: r(16) - 2, y: r(80) - 5 } : { w: r(18) - 2, h: r(40) - 3, auto: false }, !!r(2)); assert.equal(l.length, 12); good(l); }
});
test('ลากลงข้ามกล่องล่างแล้วสลับที่ ลากขึ้นก็สลับกลับ', () => {
  const a = { src: 'done', vis: 'bars', x: 0, w: 6, h: 8, auto: false }, l = [{ ...a, id: 'a', y: 0 }, { ...a, id: 'b', y: 8 }]; const down = place(l, 'a', { y: 5 }, true); assert.equal(get(down, 'b').y, 0); assert.equal(get(down, 'a').y, 8); const up = place(down, 'a', { y: 3 }, false); assert.equal(get(up, 'a').y, 0); assert.equal(get(up, 'b').y, 8);
  assert.equal(get(place(l, 'a', { y: 1 }, true), 'a').y, 0);
});
test('กล่องสูงตามเนื้อหา โตได้ หดได้ และกล่องข้างกันจบเสมอกัน · กล่องที่ตั้งความสูงเองไม่เปลี่ยน', () => {
  const a = { src: 'done', vis: 'bars', y: 0, w: 6, h: 6 }, l = [{ ...a, id: 'a', x: 0, auto: true }, { ...a, id: 'b', x: 6, auto: true }, { ...a, id: 'c', x: 0, y: 6, auto: false }]; const v = arrange(l, { a: 12, b: 10, c: 20 }); good(v);
  assert.deepEqual(['a', 'b', 'c'].map((i) => get(v, i).h), [12, 12, 6]); assert.equal(get(v, 'c').y, 12); assert.equal(get(arrange(l, { a: 5, b: 5 }), 'a').h, 5); assert.equal(get(arrange(l, { a: 500 }), 'a').h, 56);
});
test('เปลี่ยน Layout: กล่องเดิมอยู่ครบตามลำดับ ช่องที่เหลือว่างให้เลือก', () => {
  const l: T[] = HOME(); for (const k of Object.keys(LAYS)) { const p: T[] = pour(l, k); good(p); assert.deepEqual(p.filter((t) => t.src).map((t) => t.src).sort(), l.map((t) => t.src).sort(), k); assert.equal(settle(p).length, p.length); }
  const few: T[] = pour(l.slice(0, 2), 'three'); assert.equal(few.length, 6); assert.equal(few.filter((t) => !t.src).length, 4); assert.equal(few[0].src, 'chiefs');
});
test('ข้อมูลที่เก็บไว้ผิดรูปหรือมาจากรุ่นอื่น: ใช้ส่วนที่ดี ไม่ล้ม', () => {
  for (const x of [undefined, null, 5, {}, { tiles: 'x' }]) assert.equal(readDash(x).length, 12); assert.deepEqual(readDash({ tiles: [] }), []);
  const l: T[] = readDash({ tiles: [null, 4, { id: 'a', src: 'nope', x: 0 }, { id: 'b', src: 'flow', vis: 'zzz', x: 99, y: -4, w: 77, h: 'a', name: 'ก'.repeat(99) }, { id: 'b', src: 'done' }, { id: 'c', src: '__proto__' }, { id: 'd', src: 'done', vis: 'line', x: NaN, y: 1e9, w: null, h: 1e9 }] });
  good(l); assert.deepEqual(l.map((t) => t.id), ['b', 'd']); assert.equal(get(l, 'b').vis, 'flow'); assert.equal(get(l, 'b').name!.length, 40); assert.ok(l.every((t) => t.h <= 120));
});
