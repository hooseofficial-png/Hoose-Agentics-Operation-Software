// ทัวร์ครั้งแรก: จุดที่ชี้ต้องมีอยู่จริงในหน้าจอ เปิดถูกจังหวะ และไม่แตะข้อมูลของ Workspace
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEPS, STALE, resume, stepsFor } from '../../lib/tour.ts';
import { PATHS } from '../../lib/pages.ts';

const file = (p: string) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8'), proto = (n: string) => file('design/prototype/' + n + '.dc.html');
const at = (id: string) => STEPS.findIndex((s) => s.id === id), T = 1_000_000_000;

test('ทุกจุดที่ทัวร์ชี้มีอยู่ในหน้านั้นหรือแถบบน', () => {
  for (const s of STEPS) {
    assert.ok(PATHS[s.page], s.page); const html = proto(s.page) + proto('Top');
    for (const x of s.at ?? []) {
      if (x.css) { const a = x.css.match(/\[(.+)\]/)![1]; assert.ok(html.includes(a), s.id + ': ' + a); }
      else if (s.id !== 'order') assert.ok(html.includes('>' + x.text) || html.includes('</svg>' + x.text), s.id + ': ' + x.text);   // ปุ่มสั่งงานมากับ O-02.1 ไม่มีก็ข้ามขั้น
    }
  }
  assert.ok(STEPS.find((s) => s.id === 'order')!.opt);
});
test('พาไปตามลำดับเมนูบนแถบ', () => {
  const seen = [...new Set(STEPS.map((s) => s.page))], menu = [...proto('Top').match(/pages: \[[^\]]+/)![0].matchAll(/'(Main|Structure|Office|Library|Data)'/g)].map((m) => m[1]);
  assert.deepEqual(seen, menu);
});
test('เปิดเองเฉพาะบัญชีใหม่บน Overview และครั้งเดียว · กดดูซ้ำได้เสมอ', () => {
  assert.equal(resume(STEPS, 'Main', null, true, false, T), 0);
  assert.equal(resume(STEPS, 'Main', null, false, false, T), -1, 'บัญชีเดิม');
  assert.equal(resume(STEPS, 'Office', null, true, false, T), -1, 'หน้าอื่น');
  assert.equal(resume(STEPS, 'Main', 'done', true, false, T), -1, 'ดูจบหรือกดข้ามแล้ว');
  assert.equal(resume(STEPS, 'Main', 'done', false, true, T), 0, 'เปิดจากเมนูบัญชี');
});
test('ข้ามหน้าแล้วทำต่อที่เดิม · ทิ้งไว้นานไม่เด้งขึ้นกลางงาน', () => {
  const m = { id: 'org', t: T };
  assert.equal(resume(STEPS, 'Structure', m, true, false, T + 1000), at('org'));
  assert.equal(resume(STEPS, 'Library', m, true, false, T + 1000), -1);
  assert.equal(resume(STEPS, 'Structure', m, true, false, T + STALE), -1);
  assert.equal(resume(STEPS, 'Main', m, true, false, T + STALE), 0);
  assert.equal(resume(STEPS, 'Main', { id: 'ไม่มีแล้ว', t: T }, true, false, T), -1);
});
test('Workspace ของคนอื่นไม่มีขั้นล็อกกล่อง และขั้นอื่นยังครบ', () => {
  assert.deepEqual(STEPS.filter((s) => !stepsFor(true).includes(s)).map((s) => s.id), ['guard', 'lock']); assert.equal(stepsFor(false).length, STEPS.length);
});
test('ของตัวอย่างไม่ถูกเขียนลง Store หรือส่งไป server', () => {
  const s = file('app/x/Tour.tsx'); assert.ok(!/\.(set|put)\(|fetch\(|__ecoReal/.test(s)); assert.ok(s.includes('ตัวอย่าง ไม่บันทึกจริง'));
});
