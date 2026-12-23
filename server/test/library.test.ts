// การค้นผลงานใน Library (design/prototype/Library.dc.html): เจอจากชื่อ ลูกค้า และเนื้อหา · ข้อมูลผิดรูปไม่ทำให้รายการพัง · ไม่เรียก AI
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../../design/prototype/Library.dc.html', import.meta.url), 'utf8');
const line = (n: string) => html.match(new RegExp('^const ' + n + ' = .*$', 'm'))![0];
const { safe, hit } = new Function(['part', 'safe', 'hit'].map(line).join('\n') + '\nreturn { safe, hit };')() as { safe: (a: any) => any; hit: (x: any, q: string) => boolean };
const row = (a: any) => ({ name: a.name, info: 'Presentation · Sandbox', a: safe(a) });

test('ค้นจากชื่อ ชื่อลูกค้า หัวข้อ และเนื้อหา', () => {
  const x = row({ name: 'Pitch', client: 'ลานภา', body: [{ t: 'ปัญหา', p: 'ลูกค้ารอคิวนาน' }] });
  for (const q of ['', 'pitch', 'ลานภา', 'ปัญหา', 'รอคิว']) assert.ok(hit(x, q), q);
  assert.equal(hit(x, 'ไม่มีคำนี้'), false);
});
test('เนื้อหาผิดรูปยังค้นด้วยชื่อได้ ไม่โยน error และไม่แก้ของเดิม', () => {
  for (const body of ['ข้อความล้วน', [null], [undefined, 3, 'x'], {}, 7, null]) {
    const a = { name: 'Pitch', body }, before = JSON.stringify(a), x = row(a);
    assert.ok(hit(x, 'pitch')); assert.equal(hit(x, 'ไม่มีคำนี้'), false); assert.ok(Array.isArray(x.a.body) && x.a.body.every((b: any) => b && typeof b === 'object')); assert.equal(JSON.stringify(a), before);
  }
  assert.ok(hit(row({ name: 'n', body: 'ข้อความล้วน' }), 'ข้อความล้วน'));
  const good = { name: 'n', body: [{ t: 'a', p: 'b' }] }; assert.equal(safe(good), good);
});

test('ค้น → ทิ้ง → กู้ → รีเฟรช: ได้ของเดิมทุกค่า ไม่มีชิ้นซ้ำ', () => {
  const shared = (n: string) => html.match(new RegExp('^const ' + n + ' = .*$', 'm'))![0];
  for (const body of [['ข้อความเดิม', { t: 'หัวข้อ' }], 'ข้อความล้วน', [null], { x: 1 }, [{ t: 'a', p: 'b', extra: 1 }]]) {
    const asset = { id: 'a1', kind: 'deck', name: 'Pitch', body }, original = JSON.stringify(asset); let v: any = { assets: [JSON.parse(original)], trash: [], data: [], outs: [] };
    const Store = { get: () => v, set: (f: any) => { v = { ...v, ...f(v) }; } };
    const { discard, untoss } = new Function('Store', 'let n = 0; const newId = () => "t" + ++n;\n' + [shared('toss'), shared('untoss'), line('discard')].join('\n') + '\nreturn { discard, untoss };')(Store);
    assert.ok(hit(row(v.assets[0]), 'pitch')); discard('a1'); assert.equal(v.assets.length, 0); v = JSON.parse(JSON.stringify(v));
    untoss(v.trash[0].id); v = JSON.parse(JSON.stringify(v)); assert.equal(v.assets.length, 1); assert.equal(v.trash.length, 0); assert.equal(JSON.stringify(v.assets[0]), original);
  }
  assert.doesNotMatch(html, /toss\('asset', a\)(?!;? *Store\.set\(\(w\) => \(\{ assets: w\.assets\.filter\(\(y\) => y\?\.id)/);
});

test('ค้นชื่อไฟล์ของผลงาน Office เจอ · พิมพ์คำค้นที่ชิ้นที่เลือกไม่ตรง แผงรายละเอียดต้องปิด', () => {
  const office = row({ name: 'เปิดร้านเช้า · Operations', body: [{ t: 'daily-checklist.md', p: '- เปิดไฟ', who: 'Ops' }] });
  assert.ok(hit(office, 'daily-checklist.md')); assert.ok(hit(office, 'operations'));
  const src = html.match(/find: (\(e\) => \{.*?\}\); \}),/)![1];
  const run = (x: unknown, value: string) => { let state: any, left = 0; new Function('x', 'hit', 'leftPage', 'return ' + src).call({ setState: (s: any) => { state = s; } }, x, hit, () => left++)({ target: { value } }); return { state, left }; };
  assert.deepEqual(run(office, 'Daily-Check '), { state: { q: 'Daily-Check ' }, left: 0 });
  assert.deepEqual(run(office, 'ไม่มีคำนี้'), { state: { q: 'ไม่มีคำนี้', sel: null, ask: false, h: null }, left: 1 });
  assert.deepEqual(run(undefined, 'ไม่มีคำนี้'), { state: { q: 'ไม่มีคำนี้' }, left: 0 });
});

test('ปิดแผงเพราะค้นไม่ตรงแล้ว ลิงก์ภายในเดิมต้องไม่เปิดแผงซ้ำตอนกลับมาหน้า', () => {
  let v: any = { go: null }; const Store = { get: () => v, set: (f: any) => { v = { ...v, ...f(v) }; } };
  const { jump, arrived, leftPage } = new Function('Store', ['jump', 'arrived', 'leftPage'].map(line).join('\n') + '\nreturn { jump, arrived, leftPage };')(Store);
  jump('lib', 'a1'); assert.equal(arrived({}, 'lib').id, 'a1'); assert.equal(arrived({}, 'lib').id, 'a1'); leftPage('lib'); assert.equal(arrived({}, 'lib'), null);
});
