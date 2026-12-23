// QUARK ต้องทำงานได้โดยไม่เรียกโมดูลของ GHOLA (AGENTS.md: QUARK FIRST) · ไล่ import จากทุกหน้าและทุก API ของ QUARK
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
const root = new URL('../..', import.meta.url).pathname, OTHER = [/^app\/ghola\//, /^app\/api\/ghola\//], LAB = /^(server\/src\/ghola\/|lib\/ghola\.ts)/;
const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : []; });
const find = (from: string, spec: string) => { const b = spec.startsWith('@/') ? join(root, spec.slice(2)) : spec.startsWith('.') ? join(dirname(from), spec) : ''; return b && [b, b + '.ts', b + '.tsx', join(b, 'index.ts')].find((x) => existsSync(x) && statSync(x).isFile()); };
const imports = (f: string) => [...readFileSync(f, 'utf8').matchAll(/^(?:import|export)\s[^;]*?from\s+'([^']+)'/gm)].map((m) => m[1]);
test('หน้าและ API ของ QUARK ไม่ import โมดูลของ GHOLA ทั้งทางตรงและทางอ้อม', () => {
  const start = files(join(root, 'app')).filter((f) => !OTHER.some((r) => r.test(relative(root, f)))); assert.ok(start.length > 30); const bad: string[] = [];
  for (const s of start) { const seen = new Set<string>(), q: [string, string[]][] = [[s, [relative(root, s)]]]; while (q.length) { const [f, path] = q.pop()!; for (const i of imports(f)) { const t = find(f, i); if (!t || seen.has(t)) continue; seen.add(t); const r = relative(root, t); if (LAB.test(r)) bad.push([...path, r].join(' → ')); else q.push([t, [...path, r]]); } } }
  assert.deepEqual(bad, []);
});
test('หน้าจอของ QUARK ไม่เรียก API ของ GHOLA', () => { for (const f of [...files(join(root, 'app/x')), join(root, 'scripts/build-proto.mjs')]) assert.doesNotMatch(readFileSync(f, 'utf8'), /\/api\/ghola|brainFor/, relative(root, f)); });
