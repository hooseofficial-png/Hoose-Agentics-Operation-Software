// ลิงก์ของหน้าในแอป: ลิงก์สั้นไม่ซ้ำ ลิงก์เดิมยังใช้ได้ และทุกลิงก์ในต้นแบบมีหน้าปลายทาง
import test from 'node:test'; import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { PATHS, cleanHref, oldPath, pageOf } from '../../lib/pages.ts';
const root = new URL('../../', import.meta.url), dir = new URL('design/prototype/', root);
test('ลิงก์สั้นไม่ซ้ำ ไปกลับได้ และไม่ชนกับเส้นทางอื่นของแอป', () => {
  assert.equal(new Set(Object.values(PATHS)).size, Object.keys(PATHS).length);
  for (const [n, p] of Object.entries(PATHS)) { assert.match(p, /^\/[a-z-]+$/); assert.equal(pageOf(p.slice(1)), n); assert.ok(!existsSync(new URL('app' + p, root)), p); assert.ok(!existsSync(new URL('public' + p, root)), p); }
});
test('ลิงก์เดิมพาไปลิงก์สั้น และชื่อที่ไม่รู้จักไม่ผ่าน', () => {
  assert.equal(oldPath('Main.dc.html'), '/overview'); assert.equal(oldPath('Data'), '/agents');
  for (const x of ['overview', 'constructor', '__proto__', 'Nope.dc.html', '']) assert.equal(oldPath(x), undefined, x);
  for (const x of ['Main', 'constructor', 'toString', '']) assert.equal(pageOf(x), undefined, x);
});
test('href: แปลงเฉพาะหน้าในแอป คง query และ hash', () => {
  assert.equal(cleanHref('Main.dc.html'), '/overview'); assert.equal(cleanHref('/Connect.dc.html?ok=1#a'), '/connect?ok=1#a');
  for (const x of ['https://x.co/Main.dc.html', '/logout', '#top', 'Nope.dc.html', undefined, 3]) assert.equal(cleanHref(x), x);
});
test('ทุกลิงก์ในต้นแบบมีลิงก์สั้น และโค้ดแอปไม่ส่งคนไปลิงก์เดิม', () => {
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.dc.html') && f !== 'Connect.dc.html')) // Connect ในแอปวาดด้วย app/x/Connect.tsx
    for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/href(?:="|: ')([A-Za-z]+\.dc\.html)/g)) assert.ok(oldPath(m[1]), f + ' → ' + m[1]);
  const walk = (u: URL): URL[] => readdirSync(u, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? walk(new URL(encodeURIComponent(d.name) + '/', u)) : /\.tsx?$/.test(d.name) ? [new URL(encodeURIComponent(d.name), u)] : []);
  for (const u of walk(new URL('app/', root))) assert.doesNotMatch(readFileSync(u, 'utf8'), /['"`]\/[A-Z][A-Za-z]+\.dc\.html/, u.pathname);
});
