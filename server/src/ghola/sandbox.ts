// รันโค้ดที่เจ้าของวางเอง ใน QuickJS (WASM) แยกจาก Node: ไม่เห็นไฟล์ env ฐานข้อมูล หรือบัญชีอื่น
// เครื่องใหม่ทุกครั้ง · หน่วยความจำ 16 MB · คำนวณต่อเนื่องไม่เกิน 1 วินาที · รวมไม่เกิน 10 วินาที · fetch ผ่าน net.ts ไม่เกิน 5 ครั้ง
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core';
import variant from '@jitl/quickjs-singlefile-cjs-release-sync';
import { net as realNet, type Net } from './net.ts';
export type Ran = { ok: true; out: string } | { ok: false; error: string };
// วางได้ทั้งแบบ export default (input, api) => ... และโค้ดสั้น ๆ ที่ใช้ input แล้ว return
const wrap = (code: string) => /(^|[\n;])\s*export\s+default\b/.test(code) ? code : `export default async (input, api) => {\n${code}\n}`;
const BOOT = `import main from 'user';
const fetch = async (u, o = {}) => { const r = JSON.parse(await __net(String(u), JSON.stringify(o))); if (r.error) throw new Error(r.error); return { ok: r.status >= 200 && r.status < 300, status: r.status, text: async () => r.text, json: async () => JSON.parse(r.text) }; };
globalThis.fetch = fetch; globalThis.console = { log() {}, error() {}, warn() {} };
Promise.resolve().then(() => { if (typeof main !== 'function') throw new Error('export default ต้องเป็นฟังก์ชัน'); return main(__in, { fetch }); }).then(v => __out(JSON.stringify({ ok: v === undefined || v === null ? '' : typeof v === 'string' ? v : JSON.stringify(v) })), e => __out(JSON.stringify({ error: String(e && e.message || e) })));`;
export async function runCode(code: string, input: string, net: Net = realNet, ms = 10_000): Promise<Ran> {
  const vm = (await newQuickJSWASMModuleFromVariant(variant as any)).newContext(), rt = vm.runtime, end = Date.now() + ms, wait = new Set<Promise<unknown>>(); let slice = 0, res: any = null, alive = true, n = 0;
  rt.setMemoryLimit(16 << 20); rt.setMaxStackSize(256 << 10); rt.setInterruptHandler(() => Date.now() > slice); rt.setModuleLoader((name) => name === 'user' ? wrap(code) : { error: new Error('import ใช้ไม่ได้ ใช้ fetch แทน') } as any);
  const cut = (e: any) => { const m = String(e?.message ?? e); return /interrupted/.test(m) ? 'โค้ดทำงานนานเกินไป' : /out of memory/.test(m) ? 'โค้ดใช้หน่วยความจำมากเกินไป' : m.slice(0, 300); };
  const pump = () => { slice = Date.now() + 1000; const r = rt.executePendingJobs(); if (r.error) { res ??= { error: cut(vm.dump(r.error)) }; } };
  vm.setProp(vm.global, '__in', vm.newString(input));
  vm.setProp(vm.global, '__out', vm.newFunction('__out', (h) => { res ??= JSON.parse(vm.getString(h)); }));
  vm.setProp(vm.global, '__net', vm.newFunction('__net', (u, o) => {
    const d = vm.newPromise(), url = vm.getString(u), opt = vm.getString(o), say = (x: unknown) => { if (alive) { d.resolve(vm.newString(JSON.stringify(x))); } };
    const job: Promise<void> = (++n > 5 ? Promise.reject(new Error('เรียกเว็บได้ไม่เกิน 5 ครั้งต่อรอบ')) : net(url, JSON.parse(opt))).then(say, (e) => say({ error: String(e?.message ?? e) })).finally(() => wait.delete(job)); wait.add(job); return d.handle;
  }));
  try {
    slice = Date.now() + 1000; const r = vm.evalCode(BOOT, 'boot', { type: 'module' }); if (r.error) return { ok: false, error: cut(vm.dump(r.error)) };
    for (;;) { pump(); if (res) break; if (Date.now() > end) { res = { error: 'โค้ดทำงานนานเกินไป' }; break; } if (!wait.size) { res = { error: 'โค้ดไม่คืนผลลัพธ์' }; break; } let t: any; await Promise.race([...wait, new Promise((k) => { t = setTimeout(k, Math.max(1, end - Date.now())); })]); clearTimeout(t); }
    return res.error !== undefined ? { ok: false, error: cut(res.error) } : { ok: true, out: String(res.ok).slice(0, 20_000) };
  } catch (e) { return { ok: false, error: cut(e) }; } finally { alive = false; } // ไม่ dispose: เครื่องนี้ใช้ครั้งเดียวแล้วทิ้งทั้งก้อน
}
