/* ฝัง agent จาก Quasar ในหน้าเว็บ: <script type="module" src="https://…/quasar/embed.js" data-key="hoose_pk_…"></script>
   ดึงหน้าตา ความสามารถ และโค้ดล่าสุดจาก Lab ทุกครั้งที่เปิดหน้า */
import { AG } from './engine.js';
const tag = document.querySelector('script[src*="/quasar/embed.js"][data-key]'), KEY = tag?.dataset.key, API = new URL('/api/quasar/v1/agent', import.meta.url).href;
const call = async (method, body) => { let r; try { r = await fetch(API, { method, headers: { authorization: 'Bearer ' + KEY, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); } catch { throw Error('เชื่อมต่อ agent ไม่ได้ ตรวจว่าเว็บนี้อยู่ในรายการที่อนุญาต'); } const d = await r.json(); if (!r.ok) throw Error(d.error); return d; };
const el = (t, css, text) => { const e = document.createElement(t); e.style.cssText = css; if (text) e.textContent = text; return e; };
function chatBox(a) { // Agentics: ปุ่มหน้าตัวละคร กดแล้วคุย
  const font = "font:15px/1.5 Inter,'IBM Plex Sans Thai',system-ui,sans-serif;", box = el('div', font + 'position:fixed;right:20px;bottom:20px;z-index:2147483000;color:#18181b'), open = el('button', 'width:56px;height:56px;padding:0;border:0;border-radius:14px;overflow:hidden;cursor:pointer;box-shadow:0 6px 20px rgba(24,24,27,.2);display:block;margin-left:auto'), face = el('canvas', 'width:100%;display:block;image-rendering:pixelated');
  face.width = face.height = 24; AG.tile(face.getContext('2d'), a.look, 'smile'); open.append(face); open.setAttribute('aria-label', 'คุยกับ ' + a.name); open.setAttribute('aria-expanded', 'false');
  const pane = el('section', 'display:none;width:min(340px,calc(100vw - 40px));margin-bottom:12px;background:#fff;border:1px solid #e6e6eb;border-radius:14px;box-shadow:0 16px 40px rgba(24,24,27,.18);overflow:hidden'), log = el('div', 'height:min(320px,50vh);overflow:auto;padding:14px;display:flex;flex-direction:column;gap:8px'), form = el('form', 'display:flex;gap:8px;padding:10px;border-top:1px solid #e6e6eb'), q = el('input', font + 'flex:1;min-width:0;min-height:44px;padding:0 12px;border:1px solid #d4d4da;border-radius:8px;font-size:16px;color:inherit;background:#fff'), go = el('button', font + 'min-height:44px;padding:0 16px;border:0;border-radius:8px;background:#18181b;color:#fff;cursor:pointer', 'ส่ง');
  pane.setAttribute('aria-label', a.name); log.setAttribute('role', 'log'); q.setAttribute('aria-label', 'ข้อความ'); q.maxLength = 4000; form.append(q, go); pane.append(el('b', 'display:block;padding:12px 14px;border-bottom:1px solid #e6e6eb;font-weight:600', a.name), log, form); box.append(pane, open); document.body.append(box);
  const say = (t, me) => { const p = el('p', `margin:0;padding:8px 12px;border-radius:10px;max-width:85%;white-space:pre-wrap;overflow-wrap:anywhere;${me ? 'align-self:flex-end;background:#18181b;color:#fff' : 'align-self:flex-start;background:#f4f4f7'}`, t); log.append(p); log.scrollTop = 1e6; return p; };
  open.onclick = () => { const on = pane.style.display === 'none'; pane.style.display = on ? 'block' : 'none'; open.setAttribute('aria-expanded', on); if (on) q.focus(); };
  form.onsubmit = async e => { e.preventDefault(); const t = q.value.trim(); if (!t || go.disabled) return; q.value = ''; say(t, true); const p = say('…'); go.disabled = true; try { p.textContent = (await call('POST', { input: t })).output; } catch (x) { p.textContent = x.message; } go.disabled = false; log.scrollTop = 1e6; };
}
async function start() {
  const a = await call('GET'); if (a.kind !== 'mod') return chatBox(a);
  const host = document.querySelector(tag.dataset.host || '#quasar') || document.body.appendChild(el('div', 'position:fixed;left:0;right:0;bottom:0;height:0;z-index:2147483000'));
  const mod = new AG.AgentMod(host, a, { onAsk: async ({ question }) => (await call('POST', { input: question })).output, onEvent: e => dispatchEvent(new CustomEvent('quasar', { detail: e })) });
  for (const c of a.code) try { await (0, eval)(`(async (mod, host, ask) => {\n${c.code}\n})`)(mod, host, async t => (await call('POST', { input: t })).output); } catch (e) { console.error(`[quasar] โค้ด ${c.name}:`, e); }
  window.quasar = mod;
}
if (!KEY) console.error('[quasar] ใส่ data-key ในแท็ก script'); else start().catch(e => console.error('[quasar]', e.message));
