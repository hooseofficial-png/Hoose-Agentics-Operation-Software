'use client';
// ตัวแสดงผลต้นแบบ HOOSE: อ่านแม่แบบ .dc.html (แปลงไว้ใน public/proto) แล้ววาดด้วย React ให้หน้าตาและการทำงานตรงกับต้นแบบทุกจุด
import React from 'react';
import { cleanHref } from '@/lib/pages';

type Node = { tag: string; attrs: [string, string][]; kids: Node[] } | string;
type Def = { name: string; helmet: string; template: string; script: string; defaults: Record<string, unknown> };

// ---------- อ่าน HTML แบบไม่ย้ายแท็ก (ตารางกับ sc-for อยู่ตรงไหนก็คงไว้ตรงนั้น)
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['style', 'script']);
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', '#39': "'" };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m);
function parse(html: string): Node[] {
  const root = { tag: '#', attrs: [] as [string, string][], kids: [] as Node[] }, st = [root];
  const tagRe = /<!--[\s\S]*?-->|<\/([\w:-]+)\s*>|<([\w:-]+)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/g;
  let at = 0, m: RegExpExecArray | null;
  const text = (t: string) => { if (t) st[st.length - 1].kids.push(decode(t)); };
  while ((m = tagRe.exec(html))) {
    text(html.slice(at, m.index)); at = tagRe.lastIndex;
    if (m[0].startsWith('<!--')) continue;
    if (m[1]) { const t = m[1].toLowerCase(); for (let i = st.length - 1; i > 0; i--) if (st[i].tag.toLowerCase() === t) { st.length = i; break; } continue; }
    const tag = m[2], attrs: [string, string][] = [], ar = /([^\s=\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g; let a: RegExpExecArray | null;
    while ((a = ar.exec(m[3] ?? ''))) attrs.push([a[1], decode(a[2] ?? a[3] ?? a[4] ?? '')]);
    const el = { tag, attrs, kids: [] as Node[] }; st[st.length - 1].kids.push(el);
    if (RAW.has(tag.toLowerCase())) { const end = html.toLowerCase().indexOf('</' + tag.toLowerCase(), at); const raw = html.slice(at, end < 0 ? html.length : end); if (raw) el.kids.push(raw); at = end < 0 ? html.length : html.indexOf('>', end) + 1; tagRe.lastIndex = at; continue; }
    if (!m[4] && !VOID.has(tag.toLowerCase())) st.push(el);
  }
  text(html.slice(at));
  return root.kids;
}

// ---------- ช่อง {{...}}: ค่าตรงตัว หรือชื่อที่อ่านทีละจุด
const HOLE = /\{\{\s*([^}]*?)\s*\}\}/g, WHOLE = /^\{\{\s*([^}]*?)\s*\}\}$/;
function look(expr: string, scope: any[]): any {
  if (expr === 'true') return true; if (expr === 'false') return false; if (expr === 'null') return null; if (expr === 'undefined' || expr === '') return undefined;
  if (/^-?\d+(\.\d+)?$/.test(expr)) return +expr; const q = expr.match(/^(['"])(.*)\1$/); if (q) return q[2];
  const [head, ...rest] = expr.split('.'); let v: any;
  for (const s of scope) if (s && typeof s === 'object' && head in s) { v = s[head]; break; }
  for (const k of rest) v = v == null ? undefined : v[k];
  return v;
}
const fill = (s: string, scope: any[]) => { const w = s.match(WHOLE); if (w) return look(w[1], scope); return s.includes('{{') ? s.replace(HOLE, (_, e) => { const v = look(e, scope); return v == null || v === false ? '' : String(v); }) : s; };

// ---------- ชื่อคุณสมบัติแบบ React
const NAMES: Record<string, string> = { class: 'className', for: 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly', maxlength: 'maxLength', minlength: 'minLength', autocomplete: 'autoComplete', inputmode: 'inputMode', autofocus: 'autoFocus', colspan: 'colSpan', rowspan: 'rowSpan', spellcheck: 'spellCheck', contenteditable: 'contentEditable', crossorigin: 'crossOrigin', enterkeyhint: 'enterKeyHint', onDblClick: 'onDoubleClick', ondblclick: 'onDoubleClick', 'xlink:href': 'xlinkHref', 'xml:space': 'xmlSpace', srcset: 'srcSet', charset: 'charSet', 'accept-charset': 'acceptCharset', 'http-equiv': 'httpEquiv' };
const BOOL = new Set(['disabled', 'checked', 'selected', 'hidden', 'readOnly', 'required', 'open', 'multiple', 'autoFocus', 'noValidate']);
const camel = (s: string) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
function styleObj(s: string) {
  const o: Record<string, string> = {}; let depth = 0, cur = '';
  const push = () => { const i = cur.indexOf(':'); if (i > 0) { const k = cur.slice(0, i).trim(), v = cur.slice(i + 1).trim(); if (k && v) o[k.startsWith('--') ? k : camel(k.replace(/^-ms-/, 'ms-'))] = v; } cur = ''; };
  for (const c of s) { if (c === '(') depth++; if (c === ')') depth--; if (c === ';' && depth === 0) push(); else cur += c; }
  push(); return o;
}
const blob = (v: any) => typeof v === 'string' && /(^|\/)_blob\/[0-9a-f]+$/.test(v) ? v.replace(/^.*?_blob\//, '/_blob/') + '.png' : v;

// ---------- วาดแม่แบบ
type Reg = Record<string, React.ComponentType<any>>;
function draw(nodes: Node[], scope: any[], reg: Reg, keyp = ''): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  nodes.forEach((n, i) => {
    const key = keyp + i;
    if (typeof n === 'string') { const t = fill(n, scope); if (t !== '' && t != null) out.push(typeof t === 'object' ? String(t) : t); return; }
    const tag = n.tag, low = tag.toLowerCase(), A = Object.fromEntries(n.attrs);
    if (low === 'sc-if') { if (fill(A.value ?? '', scope)) out.push(<React.Fragment key={key}>{draw(n.kids, scope, reg, key + '.')}</React.Fragment>); return; }
    if (low === 'sc-for') { const list = fill(A.list ?? '', scope), as = A.as ?? 'item'; if (Array.isArray(list)) list.forEach((it, j) => out.push(<React.Fragment key={key + ':' + (it?.id ?? it?.key ?? j)}>{draw(n.kids, [{ [as]: it, [as + 'Index']: j }, ...scope], reg, key + '.' + j + '.')}</React.Fragment>)); return; }
    if (low === 'dc-import' || low === 'x-import') {
      const C = reg[A.name]; if (!C) return; const p: Record<string, any> = { key };
      for (const [k, v] of n.attrs) { if (k === 'name' || k.startsWith('hint-')) continue; p[camel(k)] = fill(v, scope); }
      out.push(<C {...p} />); return;
    }
    if (low === 'helmet') return;
    const p: Record<string, any> = { key }; let hasChange = false;
    for (const [k0, raw] of n.attrs) {
      if (k0.startsWith('hint-')) continue;
      let k = NAMES[k0] ?? NAMES[k0.toLowerCase()] ?? k0, v = fill(raw, scope);
      if (k === 'style') { v = typeof v === 'string' ? styleObj(v) : v; }
      else if (k.startsWith('on') && k.length > 2 && /^on[A-Za-z]/.test(k)) { k = 'on' + k[2].toUpperCase() + k.slice(3); if (k === 'onDblClick') k = 'onDoubleClick'; if (typeof v !== 'function') continue; if (k === 'onChange' || k === 'onInput') hasChange = true; }
      else if (k === 'ref') { if (typeof v !== 'function' && typeof v !== 'object') continue; }
      else if (BOOL.has(k)) { v = v === true || v === '' || (typeof v === 'string' && v !== 'false') || (typeof v === 'number' && v !== 0); }
      else if (!k.startsWith('aria-') && !k.startsWith('data-') && k.includes('-')) k = camel(k);
      if (k === 'src' || k === 'href') v = blob(v); if (k === 'href') v = cleanHref(v);
      if (v === undefined || (v === false && !k.startsWith('aria-') && !BOOL.has(k))) continue;
      if (typeof v === 'object' && v !== null && k !== 'style' && k !== 'ref') v = String(v);
      p[k] = v;
    }
    if ((low === 'input' || low === 'textarea' || low === 'select') && 'value' in p && !hasChange && !p.readOnly) { p.defaultValue = p.value; delete p.value; }
    if ((low === 'input') && 'checked' in p && !hasChange) { p.defaultChecked = p.checked; delete p.checked; }
    if (low === 'textarea' && n.kids.length && !('value' in p) && !('defaultValue' in p)) { p.defaultValue = draw(n.kids, scope, reg).join(''); out.push(React.createElement(tag, p)); return; }
    if (low === 'style' || low === 'script') { if (low === 'style') out.push(<style key={key} dangerouslySetInnerHTML={{ __html: String(fill(String(n.kids[0] ?? ''), scope)) }} />); return; }
    out.push(React.createElement(tag, p, ...(VOID.has(low) ? [] : draw(n.kids, scope, reg, key + '.'))));
  });
  return out;
}

// ---------- DCLogic: คลาสฐานที่สคริปต์ต้นแบบใช้
export class DCLogic<P = any, S = any> extends React.Component<P, S> {
  declare __tree: Node[]; declare __reg: Reg;
  renderVals(): any { return {}; }
  render() {
    let vals: any = {};
    try { vals = this.renderVals() ?? {}; } catch (e) { console.error('[proto]', (this.constructor as any).displayName, e); }
    return <>{draw(this.__tree, [vals, this.props], this.__reg)}</>;
  }
}

// ---------- โหลดและสร้างคอมโพเนนต์
const cache: Record<string, Promise<Def>> = {}, reg: Reg = {}, helmets = new Set<string>();
// บัญชีเจ้าของได้ฉบับเต็มของบางหน้าจาก /api/proto (ต้องล็อกอิน) · คนอื่นได้ฉบับที่ไม่มีข้อมูลของ HOOSE
let index: Promise<{ v: string; owner: string[] }> | null = null, owner = false;
export const setOwner = (on: boolean) => { owner = on; };
const load = (n: string) => cache[n] ??= (index ??= fetch('/proto/index.json', { cache: 'no-cache' }).then((r) => r.json())).then((ix) => fetch(owner && ix.owner.includes(n) ? '/api/proto/' + n : '/proto/' + n + '.json?v=' + ix.v, { cache: 'default' })).then((r) => { if (!r.ok) throw new Error('missing ' + n); return r.json(); });
function helmet(h: string) {
  if (!h || helmets.has(h)) return; helmets.add(h);
  for (const n of parse(h)) { if (typeof n === 'string') continue; const t = n.tag.toLowerCase(), A = Object.fromEntries(n.attrs);
    if (t === 'style') { const s = document.createElement('style'); s.textContent = String(n.kids[0] ?? ''); document.head.appendChild(s); }
    else if (t === 'link' && A.href && !document.querySelector(`link[href="${A.href}"]`)) { const l = document.createElement('link'); for (const [k, v] of n.attrs) l.setAttribute(k, v); document.head.appendChild(l); } }
}
function define(d: Def) {
  if (reg[d.name]) return;
  let Logic: any = DCLogic;
  if (d.script.trim()) {
    try { Logic = new Function('DCLogic', 'React', d.script + '\n;return typeof Component === "undefined" ? null : Component;')(DCLogic, React) ?? DCLogic; }
    catch (e) { console.error('[proto] script', d.name, e); }
  }
  const C = class extends Logic { static displayName = d.name; static defaultProps = d.defaults; };
  C.prototype.__tree = parse(d.template); C.prototype.__reg = reg;
  reg[d.name] = C as any;
}
export async function prepare(name: string, seen = new Set<string>()): Promise<void> {
  if (seen.has(name) || reg[name]) return; seen.add(name);
  const d = await load(name);
  const kids = [...new Set([...d.template.matchAll(/<(?:dc|x)-import[^>]*\sname="([^"]+)"/g)].map((m) => m[1]))];
  await Promise.all(kids.map((k) => prepare(k, seen).catch(() => {})));
  helmet(d.helmet); define(d);
}
export const component = (n: string) => reg[n];
// กล่องที่เขียนด้วย React ตรงๆ (ข้อมูลสดจาก API) ให้แม่แบบเรียกด้วย <dc-import name> ได้เหมือนชิ้นอื่น
export const provide = (all: Reg) => { Object.assign(reg, all); };
