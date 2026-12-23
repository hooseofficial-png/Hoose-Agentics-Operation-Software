import { AG } from './engine.js';
import { SKILLS, WORK, MODSK, KINDS, PEOPLE, EXTRAS, SCOPES, scopeName, SITS, AXES, HATS, OUTFITS, TOOLS, COLORS, POLICY, GROUPS, ON, BLANK, str, newId, norm, buildPrompt, hide, clean, chunk, slug, config, agentJson, modJs, demoHtml, jsonl, zip, clientJs, SETMAX, tally, meta, rowChunks, rowExam, mineQ } from './data.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const LS = { get: k => { try { return JSON.parse(localStorage.getItem('labs:' + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('labs:' + k, JSON.stringify(v)); return true; } catch { return false; } } };
const fresh = () => ({ ...norm({ ...JSON.parse(JSON.stringify(BLANK)), id: newId(), policy: { ...ON } }, AG), name: '', draft: true });
const S = { sample: false, web: false, aiWhy: '', profile: null, agents: [], know: {}, lib: [], view: 'labs', cur: null, draft: null, sit: 'greet', os: new Set(), open: false, events: [], train: null, depth: 'deep', cat: 'all', sort: 'new', item: null, talk: {}, sets: null, rows: {}, pubSets: [], set: null, col: null };
const cur = () => S.agents.find(a => a.id === S.cur) || S.draft;
let toastT; const toast = m => { $('#toast').textContent = m; if (!calm()) $('#toast').animate([{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }], { duration: 220, easing: 'ease-out' }); clearTimeout(toastT); toastT = setTimeout(() => $('#toast').textContent = '', 4200); };
/* ---------- ฉลองและการเคลื่อนไหวเล็ก ๆ: ปิดเองเมื่อเครื่องตั้งลดการเคลื่อนไหว ---------- */
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const pop = (el, k = 1.06) => { if (el && !calm()) el.animate([{ transform: 'scale(1)' }, { transform: `scale(${k})`, offset: .4 }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' }); };
function party(from) { // ไม่ใส่ from = งานใหญ่สำเร็จ พลุสองข้างจอ · ใส่ element = พลุเล็กตรงนั้น
  if (calm()) return; $('#party')?.remove(); const c = document.createElement('canvas'), x = c.getContext('2d'), W = c.width = innerWidth, H = c.height = innerHeight, C = ['#39ff14', '#f52232', '#ffc800', '#29b6ff', '#ed2b83', '#8235e8'], P = [];
  c.id = 'party'; c.setAttribute('aria-hidden', 'true'); ($('dialog[open]') || document.body).append(c);
  const add = (n, px, py, ang, spread, v) => { for (let i = 0; i < n; i++) { const a = ang + (Math.random() - .5) * spread, s = v * (.45 + Math.random() * .75); P.push({ x: px, y: py, vx: Math.cos(a) * s, vy: Math.sin(a) * s, c: C[i % C.length], s: from ? 4 : Math.random() < .3 ? 12 : 8, f: Math.random() * 6 }); } };
  if (from) { const b = from.getBoundingClientRect(); add(16, b.left + b.width / 2, b.top + b.height / 2, -Math.PI / 2, 4, 260); } else { const v = Math.min(1150, 520 + H * .7); add(55, 0, H * .85, -1.05, .8, v); add(55, W, H * .85, -Math.PI + 1.05, .8, v); }
  const T = from ? 750 : 2400, t0 = performance.now(); let last = t0;
  const step = now => { const d = Math.max(0, Math.min(.04, (now - last) / 1000)), t = Math.max(0, now - t0); last = now; x.clearRect(0, 0, W, H); x.globalAlpha = Math.max(0, Math.min(1, (T - t) / (T * .3))); for (const p of P) { p.vy = Math.min(p.vy + (from ? 700 : 900) * d, 420); p.vx *= 1 - 1.1 * d; p.x += p.vx * d; p.y += p.vy * d; const w = Math.floor(t / 90 + p.f) % 3 ? p.s : p.s / 2; x.fillStyle = p.c; x.fillRect(Math.round(p.x / 2) * 2, Math.round(p.y / 2) * 2, w, p.s); } if (t < T && c.isConnected) requestAnimationFrame(step); else c.remove(); };
  requestAnimationFrame(step);
}
function countUp(el, a, b) { if (!el || calm() || a === b) return; const n = el.firstChild, t0 = performance.now(), f = t => { const k = Math.max(0, Math.min(1, (t - t0) / 900)); n.data = Math.round(a + (b - a) * (1 - (1 - k) ** 3)); if (k < 1 && el.isConnected) requestAnimationFrame(f); }; n.data = a; requestAnimationFrame(f); }
const aiErr = e => e?.name === 'AbortError' ? 'หยุดแล้ว' : e?.say || 'เชื่อมต่อระบบไม่สำเร็จ ลองใหม่อีกครั้ง';

/* ---------- เรียก API จริง (/api/ghola) ---------- */
class ApiErr extends Error { constructor(status, d) { super(d?.say || d?.error || 'ระบบขัดข้อง'); this.status = status; this.code = d?.error; this.say = d?.say || (status >= 500 ? 'ระบบขัดข้อง ลองใหม่อีกครั้ง' : 'ทำไม่สำเร็จ'); } }
async function api(method, path, body, signal) {
  if (S.guest && path !== 'boot') { signIn(); throw new ApiErr(401, { error: 'signin', say: 'เข้าสู่ระบบก่อน' }); }
  let r; try { r = await fetch('/api/ghola/' + path, { method, signal, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) }); } catch (e) { if (e.name === 'AbortError') throw e; throw new ApiErr(0, { error: 'network', say: 'ต่ออินเทอร์เน็ตไม่ได้ ลองใหม่อีกครั้ง' }); }
  if (r.status === 401) { if (path !== 'boot') { S.guest = true; signIn('หมดเวลาเข้าสู่ระบบ เข้าใหม่แล้วทำต่อได้เลย'); } throw new ApiErr(401, { error: 'signin', say: 'เข้าสู่ระบบก่อน' }); }
  const d = await r.json().catch(() => null); if (!r.ok) throw new ApiErr(r.status, d); if (!d) throw new ApiErr(502); return d;
}
const askAi = (job, b, signal) => api('POST', 'ai/' + job, { rid: crypto.randomUUID(), ...b }, signal);

/* ---------- พื้นหลังสองสี เริ่มจากขาว ---------- */
function setBg(v) { document.body.dataset.bg = v; LS.set('bg', v); $$('[data-a=bg]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); }

/* ---------- ที่เก็บข้อมูล: เขียนทีละครั้งต่อเอกสาร ถ้าพลาดขึ้นแถบให้ลองบันทึกใหม่ ---------- */
const chain = {}, failed = new Map();
const note = () => { const n = $('#note'); n.hidden = !failed.size; n.innerHTML = failed.size ? `ยังไม่ได้บันทึก ${failed.size} รายการ: ${esc([...failed.values()].at(-1).why)} <button class="link" data-a="retry">ลองบันทึกใหม่</button>` : ''; };
function push(key, fn) { if (S.guest && !S.profile?.id) { signIn(); return Promise.resolve(false); } return chain[key] = (chain[key] || Promise.resolve()).then(async () => { try { const d = await fn(); failed.delete(key); note(); return d || true; } catch (e) { if (e.code === 'stale') { failed.delete(key); note(); toast(e.say); await reload(); return false; } failed.set(key, { fn, why: aiErr(e) }); note(); return false; } }); }
const load = r => Object.assign(norm(r), { ver: r.ver, running: r.running, active: r.active !== false, uses: r.uses || 0, level: r.level || 1, next: r.next || 30, codes: r.codes || [] });
const wire = a => { const { keys, brief, draft, ver, running, train, at, active, uses, level, next, codes, ...x } = a; return { ...x, train: { lessons: train.lessons, mine: train.mine } }; };
const putAgent = a => push('a' + a.id, async () => { const d = await api('PUT', 'agents/' + a.id, { agent: wire(a), ver: a.ver || 0 }); a.ver = d.ver; return d; });
async function reload() { try { const d = await api('GET', 'boot'); take(d); render(); } catch (e) { toast(aiErr(e)); } }
function take(d) { S.profile = d.me; S.sample = S.web = d.me.ai; S.aiWhy = d.me.aiWhy; S.agents = d.agents.map(load).sort((a, b) => b.at - a.at); S.sets = d.sets.map(nset); S.rows = {}; S.know = S.draft ? { [S.draft.id]: S.know[S.draft.id] || [] } : {}; if (S.cur && !S.agents.some(a => a.id === S.cur)) S.cur = null; }
const pend = {};
function save(a, now) { a.at = Date.now(); if (a.draft) return; clearTimeout(pend[a.id]); const go = () => { delete pend[a.id]; return putAgent(a); }; if (now) return go(); pend[a.id] = setTimeout(go, 700); }
async function flush(a) { if (pend[a.id]) { clearTimeout(pend[a.id]); delete pend[a.id]; return putAgent(a); } return chain['a' + a.id]; }
addEventListener('beforeunload', e => { if (Object.keys(pend).length || failed.size) e.preventDefault(); });
const loading = {};
async function know(id) {
  const g = agentOf(id); if (g?.sets.length) await Promise.all(g.sets.map(rowsOf)); if (S.know[id]) return S.know[id];
  return loading[id] ||= (async () => { const out = []; let from = 0; while (from !== null) { const d = await api('GET', `agents/${id}/knowledge?from=${from}`); out.push(...d.items); from = d.next; } return S.know[id] = out; })().finally(() => delete loading[id]);
}
const idx = {}; // ดัชนีค้นความรู้ สร้างใหม่เมื่อไฟล์เปลี่ยน
const chunks = id => [...(S.know[id] || []).flatMap(chunk), ...setChunks(agentOf(id))];
function finder(id) { const k = S.know[id] || [], key = k.map(x => x.id).join() + setsOf(agentOf(id)).map(x => x + (setBy(x).at || '')).join(); if (idx[id]?.key !== key) idx[id] = { key, f: AG.makeIndex(chunks(id)) }; return idx[id].f; }

async function logout() { try { const r = await fetch('/api/ghola/auth', { method: 'DELETE' }); if (!r.ok) throw 0; } catch { return toast('ออกจากระบบไม่สำเร็จ ลองใหม่'); } Object.keys(pend).forEach(k => { clearTimeout(pend[k]); delete pend[k]; }); failed.clear(); location.replace('/ghola'); }
/* ---------- เข้าสู่ระบบ: เปิด GHOLA ได้เลย ถามเมื่อต้องบันทึกหรือใช้ AI เท่านั้น ---------- */
const GERR = { google_off: 'เข้าด้วย Google ยังไม่เปิดใช้', google_cancel: 'ยกเลิกการเข้าด้วย Google', google_email: 'บัญชี Google นี้ยังไม่ยืนยันอีเมล', google_state: 'คำขอหมดอายุ ลองกดใหม่' };
function signIn(why = '', up = false, err = '') {
  const d = $('#inDlg'), old = $('#inMail')?.value || ''; if (d.open && !why && !err && (up ? '1' : '') === d.dataset.up) return; d.dataset.up = up ? '1' : '';
  d.innerHTML = `<form id="fIn" class="stack"><h2>${up ? 'สมัคร' : 'เข้าสู่ระบบ'} GHOLA</h2>${why ? `<p class="mut">${esc(why)}</p>` : ''}<a class="btn" id="inG" href="/api/ghola/auth/google" hidden>ใช้บัญชี Google</a>${up ? '<label class="f" for="inName">ชื่อ<input id="inName" maxlength="60" autocomplete="name"></label>' : ''}<label class="f" for="inMail">อีเมล<input id="inMail" type="email" required autocomplete="email" value="${esc(old)}"></label><label class="f" for="inPw">รหัสผ่าน<input id="inPw" type="password" required minlength="8" autocomplete="${up ? 'new' : 'current'}-password"></label><p class="warn" id="inErr" role="alert" ${err ? '' : 'hidden'}>${esc(err)}</p><button class="go wide">${up ? 'สมัคร' : 'เข้าสู่ระบบ'}</button><div class="row"><button type="button" class="link" data-a="inUp" data-v="${up ? '' : '1'}">${up ? 'มีบัญชีแล้ว' : 'สมัครใหม่'}</button><span class="grow"></span>${up ? '' : '<button type="button" class="link" id="inF" hidden>ลืมรหัสผ่าน</button>'}<button type="button" class="link" data-a="inNo">ไว้ทีหลัง</button></div></form>`;
  authCan().then(c => { const g = $('#inG'), f = $('#inF'); if (g) g.hidden = !c.google; if (f) { f.hidden = !c.mail; f.onclick = async () => { const m = $('#inMail'), e = $('#inErr'); if (!m.reportValidity()) return; f.disabled = true; const x = await authDo({ do: 'forgot', email: m.value }); f.disabled = false; e.textContent = x.say; e.hidden = false; }; } });
  if (!d.open) d.showModal(); $('#inMail').focus();
}
let canP; const authCan = () => canP ??= fetch('/api/ghola/auth', { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
const authDo = async b => { try { const r = await fetch('/api/ghola/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }), d = await r.json(); return { ok: r.ok, say: '', ...d }; } catch { return { ok: false, say: 'ต่อระบบไม่ได้ ลองใหม่' }; } };
// ลิงก์จากอีเมลและรหัสรับสิทธิ์อยู่หลัง # · อ่านแล้วลบออกจากแถบที่อยู่ทันที
let waitLink = '';
async function byLink(h = location.hash) {
  const m = h.match(/^#(verify|reset|claim)=([\w-]{43})$/); if (!m) return; if (location.hash === h) history.replaceState(null, '', location.pathname); const [, k, token] = m, d = $('#inDlg'), T = { verify: ['ยืนยันอีเมล', 'กดเพื่อยืนยันว่าอีเมลนี้เป็นของคุณ', 'ยืนยัน'], reset: ['ตั้งรหัสผ่านใหม่', 'บันทึกแล้วทุกเครื่องต้องเข้าสู่ระบบใหม่', 'บันทึก'], claim: ['รับ agent เดิมของคุณ', 'agent และ key เดิมจะย้ายมาอยู่ในบัญชีที่คุณเข้าอยู่ตอนนี้ ใช้รหัสนี้ได้ครั้งเดียว', 'รับเข้าบัญชีนี้'] }[k];
  if (k === 'claim' && S.guest) { waitLink = h; return signIn('เข้าสู่ระบบก่อน แล้วจะรับ agent เดิมให้ต่อ'); }
  d.dataset.up = ''; d.innerHTML = `<form class="stack"><h2>${T[0]}</h2><p class="mut">${T[1]}</p>${k === 'reset' ? '<label class="f" for="nPw">รหัสผ่านใหม่<input id="nPw" type="password" required minlength="8" maxlength="200" autocomplete="new-password"></label>' : ''}<p class="warn" role="alert" hidden></p><button class="go wide">${T[2]}</button><button type="button" class="link" data-a="inNo">ปิด</button></form>`; if (!d.open) d.showModal();
  $('form', d).onsubmit = async ev => { ev.preventDefault(); ev.stopPropagation(); const b = $('button.go', d), e = $('.warn', d); b.disabled = true; const r = await authDo({ do: k, token, password: $('#nPw')?.value }); if (r.ok) { toast(k === 'claim' ? `รับ agent ${r.agents} ตัวแล้ว` : k === 'verify' ? 'ยืนยันอีเมลแล้ว' : 'ตั้งรหัสใหม่แล้ว เข้าสู่ระบบได้เลย'); d.close(); if (k !== 'reset') setTimeout(() => location.reload(), 900); return; } b.disabled = false; e.textContent = r.say; e.hidden = false; };
}
addEventListener('hashchange', () => byLink());
async function signGo(f) {
  const b = $('button.go', f), e = $('#inErr'), up = !!$('#inDlg').dataset.up; b.disabled = true; e.hidden = true; let r, d;
  try { r = await fetch('/api/ghola/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ do: up ? 'up' : 'in', email: $('#inMail').value, password: $('#inPw').value, name: $('#inName')?.value }) }); d = await r.json(); if (!r.ok) throw 0; const was = S.profile?.id, me = await api('GET', 'boot'); if (was && was !== me.me.id) return location.reload(); S.guest = false; take(me); if (waitLink) { const h = waitLink; waitLink = ''; setTimeout(() => byLink(h), 60); } } catch { e.textContent = d?.say || 'ต่อระบบไม่ได้ ลองใหม่'; e.hidden = false; b.disabled = false; return; }
  $('#inDlg').close(); render(); idleReset(); subLib(); if (failed.size) A.retry(); toast('เข้าสู่ระบบแล้ว');
}
const gate = (M, t) => { M.innerHTML = `<section class="stack gate"><h1>${t}</h1><p class="mut">เข้าสู่ระบบเพื่อดูของคุณ</p><div><button class="go" data-a="signIn">เข้าสู่ระบบ</button></div></section>`; };
const activeAt = t => { try { if (t) localStorage.setItem('ghola-active', t); return +localStorage.getItem('ghola-active') || 0; } catch { return 0; } };
let idleT; const idleWait = ms => { clearTimeout(idleT); const m = S.profile?.idle ?? 30; if (S.open && m && !S.guest) idleT = setTimeout(() => { const left = activeAt() + m * 6e4 - Date.now(); S.train?.on ? idleReset() : left > 1000 ? idleWait(left) : logout(); }, ms ?? m * 6e4); }, idleReset = () => { activeAt(Date.now()); idleWait(); };
['pointerdown', 'keydown'].forEach(e => addEventListener(e, idleReset, { passive: true }));

/* ---------- Community ---------- */
async function subLib() {
  if (S.guest) { S.libOn = true; return; }
  try { const d = await api('GET', 'community'); S.lib = d.agents.map(x => ({ ...x, a: { ...norm(x.a), at: x.a.at } })); S.pubSets = d.sets.map(x => ({ ...nset(x), key: x.key, mine: x.mine, by: x.by })); S.libErr = ''; } catch (e) { S.libErr = aiErr(e); }
  S.libOn = true; if (!S.open) return; if (S.view === 'labs') { sec('ai'); profile(); } else if (!document.activeElement?.matches('input,textarea')) render();
}
const items = () => S.lib, starters = () => S.lib.filter(x => x.uid === 'ghola'), count = (k, key) => { const x = S.lib.find(i => i.key === key); return x ? (k === 'like' ? x.likes : x.copies) : 0; };
async function mark(kind, key, on) { try { const d = await api('PUT', 'community/react', { id: key, kind, on }), x = S.lib.find(i => i.key === key); if (x) { x.likes = d.likes; x.copies = d.copies; if (kind === 'like') x.liked = on; } likeUi(); return true; } catch (e) { toast(aiErr(e)); return false; } }
const mineShared = () => S.lib.filter(x => x.mine);
const unshare = async id => { try { await api('DELETE', `agents/${id}/public`); await subLib(); return true; } catch (e) { toast(aiErr(e)); return false; } };
const cover = (a, cls = '') => `<span class="cover ${cls}" style="background:color-mix(in srgb,${a.look.body} 13%,var(--stg))"><canvas width="34" height="36" data-body="${a.behaviors.greet.pose}" data-face="${a.behaviors.greet.face}" data-look='${JSON.stringify(a.look)}'></canvas></span>`;
const card = x => `<button class="cc" data-a="item" data-v="${esc(x.key)}">${cover(x.a)}<span class="t">${esc(x.a.name)}</span><span class="mut">โดย ${esc(x.by)}</span><span class="mut n">${count('like', x.key)} ถูกใจ · ${count('copy', x.key)} หยิบไปใช้</span></button>`;
function community(M) {
  if (S.item) { const x = items().find(i => i.key === S.item); if (x) return detail(M, x); S.item = null; }
  M.innerHTML = `<div class="hero"><h1>Community</h1><input id="find" type="search" aria-label="ค้นหา" placeholder="ค้นหาชื่อ หน้าที่ หรือผู้สร้าง" value="${esc(S.q || '')}"></div>
    <div class="bar"><div class="cats">${[['all', 'ทั้งหมด'], ...GROUPS.map(g => [g, g]), ['mine', 'ของฉัน']].map(([k, n]) => `<button data-a="cat" data-v="${esc(k)}" aria-pressed="${S.cat === k}">${esc(n)}</button>`).join('')}</div><select id="sort" aria-label="เรียงตาม"><option value="new" ${S.sort === 'new' ? 'selected' : ''}>ใหม่ล่าสุด</option><option value="like" ${S.sort === 'like' ? 'selected' : ''}>ถูกใจมากสุด</option><option value="copy" ${S.sort === 'copy' ? 'selected' : ''}>หยิบไปใช้มากสุด</option></select></div><div class="cgrid" id="cgrid"></div>`; grid();
}
function grid() {
  const g = $('#cgrid'); if (!g) return; const q = (S.q || '').toLowerCase().trim();
  if (S.cat === 'mine') { g.innerHTML = S.agents.length ? S.agents.map(a => { return `<div class="cc">${cover(a)}<span class="t">${esc(a.name)}</span>${vis(a)}</div>`; }).join('') : '<p class="mut">ยังไม่มี agent ของคุณ สร้างตัวแรกที่หน้า Labs</p>'; return paint(g); }
  const L = items().filter(x => (S.cat === 'all' || x.a.group === S.cat) && (!q || (x.a.name + x.a.tag + x.a.role + x.by).toLowerCase().includes(q))).sort((x, y) => S.sort === 'new' ? y.a.at - x.a.at : count(S.sort, y.key) - count(S.sort, x.key));
  g.innerHTML = !S.libOn ? '<p class="mut">กำลังโหลด…</p>' : S.libErr ? `<div><p class="warn">${esc(S.libErr)}</p><button data-a="libRetry">ลองใหม่</button></div>` : L.map(card).join('') || '<p class="mut">ไม่พบ agent ที่ตรงกัน</p>'; paint(g);
}
const likeUi = () => { const b = $('#like'), k = S.item; if (b) { const on = !!S.lib.find(i => i.key === k)?.liked; b.setAttribute('aria-pressed', on); b.textContent = `${on ? 'ถูกใจแล้ว' : 'ถูกใจ'} ${count('like', k)}`; $('#copies').textContent = `หยิบไปใช้ ${count('copy', k)} ครั้ง`; } };
function detail(M, x) {
  const a = x.a, more = items().filter(i => i.uid === x.uid && i.key !== x.key).slice(0, 4);
  M.innerHTML = `<button class="link start0" data-a="back">กลับไป Community</button><div class="det"><div><div class="stage big" id="stage" style="background-color:color-mix(in srgb,${a.look.body} 10%,var(--stg))"></div><div class="opts">${Object.entries(SITS).map(([k, n]) => `<button data-a="act" data-v="p:${k}">${n}</button>`).join('')}</div></div>
    <div class="info"><h1>${esc(a.name)}</h1><p class="mut">โดย ${esc(x.by)}${a.from ? ` · ต่อยอดจาก ${esc(a.from.name)} ของ ${esc(a.from.by)}` : ''}</p><div class="row">${x.mine ? `<button data-a="unshare" data-v="${a.id}">Keep it private</button>` : `<button class="go" data-a="fork" data-v="${esc(x.key)}">หยิบไปใช้</button>`}<button id="like" data-a="like" ></button></div><p class="mut" id="copies"></p>
    ${AG.SUSPECT.test(JSON.stringify(a)) ? '<p class="warn">มีข้อความคล้ายคำสั่งหลอก AI อ่าน Prompt ก่อนใช้</p>' : ''}<p class="pre">${esc(a.desc || a.role || a.tag)}</p>
    <dl><dt>สายงาน</dt><dd>${esc(a.group)}</dd><dt>ฟังก์ชัน</dt><dd>${a.skills.map(k => SKILLS[k][0]).join(', ') || 'ไม่มี'}</dd>${x.score ? `<dt>คะแนนสอบ</dt><dd>${x.score}/100 ตรวจโดย Claude ตอนเทรนครั้งล่าสุด</dd>` : ''}<dt>การใช้งาน</dt><dd>แก้ไขและใช้ต่อได้</dd></dl><p class="mut">ตัวที่หยิบไปจะเปิดสิทธิ์แค่ "ดู" จนกว่าคุณจะเปิดเพิ่ม</p><details><summary>ดู Prompt ทั้งหมด</summary><pre>${esc(buildPrompt(a))}</pre></details></div></div>
    ${more.length ? `<h2>อื่น ๆ จาก ${esc(x.by)}</h2><div class="cgrid">${more.map(card).join('')}</div>` : ''}`;
  paint(M); likeUi(); mod?.destroy(); mod = new AG.AgentMod($('#stage'), { ...config(a), skills: a.skills.filter(k => k === 'walk' || k === 'greet') }, { bottom: 24, scale: 6, memoryOnly: true, onTap: () => play('greet') });
}

/* ---------- วาดภาพ ---------- */
function paint(r = document) { $$('canvas[data-face]', r).forEach(c => { const x = c.getContext('2d'), l = JSON.parse(c.dataset.look); if (c.dataset.body) AG.draw(x, l, { pose: c.dataset.body, face: c.dataset.face, t: 2 }); else AG.tile(x, l, c.dataset.face); }); }
const face = (f, look) => `<canvas class="tile" width="24" height="24" data-face="${f}" data-look='${JSON.stringify(look)}'></canvas>`;
const pic = a => face(a.behaviors.greet.face, a.look);
/* โครงเส้นปะ: เส้นรอบนอกอย่างเดียว เป็นเส้นทึบเมื่อพร้อมสร้าง */
function skeleton(a) { const on = !!(a.name.trim() && a.role.trim()), now = on && !S.skOn; S.skOn = on; return `<div class="skel"><svg viewBox="100 10 200 330" role="img" aria-label="${on ? 'พร้อมสร้าง agent' : 'agent ที่ยังไม่ถูกสร้าง'}"><path ${now ? 'pathLength="100"' : ''} class="${on ? 'on' : ''} ${now ? 'now' : ''}" d="M184 34V20H216V34H272V62H280V176H262V186H288V258H262V268H252V312H256V330H212V312H216V268H184V312H188V330H144V312H148V268H138V258H112V186H138V176H120V62H128V34Z"/></svg></div>`; }

/* ---------- Labs ---------- */
let mod;
function render() {
  $$('header nav button').forEach(b => b.setAttribute('aria-current', b.dataset.v === S.view)); who(); mod?.destroy(); mod = null; const M = $('#main'), h = '#' + S.view, at = S.view + (S.item || '') + (S.view === 'library' ? S.set || '' : ''); if (S.at !== at) { S.at = at; M.classList.remove('enter'); void M.offsetWidth; M.classList.add('enter'); setTimeout(() => M.classList.remove('enter'), 700); } if (location.hash !== h) try { history.replaceState(null, '', h); } catch { }
  if (S.guest && S.view !== 'labs') return gate(M, { account: 'บัญชี', community: 'Community', collection: 'Collection', library: 'Library' }[S.view]);
  if (S.view === 'account') return account(M); if (S.view === 'community') return community(M); if (S.view === 'collection') return collection(M); if (S.view === 'library') return library(M);
  M.innerHTML = `<div class="lab"><section class="left" id="left" aria-label="Agent"></section><section class="cmd" id="right" aria-label="คำสั่ง"></section></div>`;
  left(); right(); const a = cur(); if (!S.know[a.id]) know(a.id).then(() => { if (cur() === a) ['files', 'train', 'api', 'export'].forEach(sec); }).catch(e => { S.kErr = a.id; if (cur() === a) sec('files'); toast(aiErr(e)); });
}
function left() {
  const a = cur(), L = $('#left'); if (!L) return; L.classList.toggle('empty', !!a.draft); S.events = [];
  if (a.draft) { mod?.destroy(); mod = null; L.innerHTML = skeleton(a); return; }
  if (a.kind === 'agent') { mod?.destroy(); mod = null; L.innerHTML = `<div id="pf"></div><div class="talk" id="talk"></div><form class="ask" id="askF"><input id="q" maxlength="4000" autocomplete="off" aria-label="คุยกับ agent" placeholder="${S.sample ? 'ถามหรือสั่งงาน' : S.aiWhy}" ${S.sample ? '' : 'disabled'}><button ${S.sample ? '' : 'disabled'}>ส่ง</button></form>`; profile(); talk(); return; }
  L.innerHTML = `<div id="pf"></div><div class="stage" id="stage"></div><div class="sits" id="sits"></div><form class="ask" id="askF"><input id="q" maxlength="600" autocomplete="off" aria-label="คุยกับ agent" placeholder="${S.sample ? 'ลองคุย หรือสั่ง เช่น ล็อกหน้าจอ' : S.aiWhy}" ${S.sample ? '' : 'disabled'}><button ${S.sample ? '' : 'disabled'}>ส่ง</button></form><ul class="log" id="log" aria-label="รายงานจาก agent"></ul>`; profile(); mountMod();
}
function talk() { const t = $('#talk'), a = cur(); if (!t) return; const m = S.talk[a.id] || []; t.innerHTML = m.length ? m.map(x => `<p class="${x.me ? 'me' : ''}">${esc(x.t)}</p>`).join('') : `<div class="none"><p>${esc(a.role)}</p><div class="opts">${a.skills.map(k => `<span class="mut">${SKILLS[k][0]}</span>`).join('')}</div></div>`; t.scrollTop = 1e6; }
const profile = () => { const a = cur(), p = $('#pf'); if (!p) return; const r = a.train.runs[0]; p.innerHTML = `${pic(a)}<div><h2>${esc(a.name)}</h2><p class="mut">${KINDS[a.kind][0]}${a.person !== 'none' ? ' · แบบจำลองบุคคล' : ''} · ${esc(a.tag || a.group)}</p></div><p class="mut">${r ? `สอบได้ ${Number(r.after)}/100` : 'ยังไม่ได้เทรน'}</p>${vis(a)}`; paint(p); };
function mountMod() {
  const a = cur(); if (a.kind !== 'mod') return talk(); mod?.destroy(); $('#stage').replaceChildren(); mod = new AG.AgentMod($('#stage'), config(a), { bottom: 20, memoryOnly: true, onTap: () => play('greet'), onEvent: e => { S.events.unshift(e); logs(); } });
  if (S.pass?.[a.id]) mod.pass = S.pass[a.id];
  const run = a.policy.run, b = [['p:greet', 'ทัก'], ['p:alert', 'เจอเรื่องแปลก'], ['p:ok', 'สำเร็จ']]; if (run && a.skills.includes('lock')) b.push(['lock', 'ล็อก']); if (run && a.skills.includes('auth')) b.push(['auth', 'ยืนยันตัวตน']); if (a.skills.includes('scan') && a.policy.read) b.push(['scan', 'ส่องข้อมูลลับ']);
  $('#sits').innerHTML = b.map(([k, n]) => `<button data-a="act" data-v="${k}">${n}</button>`).join(''); logs();
}
const LOGN = { locked: 'ล็อกแล้ว', unlocked: 'ปลดล็อกแล้ว', auth_asked: 'ถามยืนยันตัวตน', auth_cancelled: 'ยกเลิกการยืนยัน', passcode_failed: 'รหัสผิดหลายครั้ง', click_burst: 'กดรัว', bulk_copy: 'คัดลอกจำนวนมาก', injection: 'คำสั่งหลอก AI', long_away: 'หายไปนาน', scan: 'ผลการส่อง' };
const logs = () => { const l = $('#log'); if (l) l.innerHTML = S.events.slice(0, 5).map(e => `<li>${new Date(e.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} ${LOGN[e.type] || esc(e.type)} ${esc(e.detail)}</li>`).join(''); };
const play = (s, l) => mod?.play(s, l);
async function act(k) {
  if (!mod) return; if (k.startsWith('p:')) return play(k.slice(2));
  if (k === 'lock' || k === 'auth') { const a = S.cur, m = mod; const ok = await (k === 'lock' ? m.lock() : m.auth('ยืนยันก่อนทำเรื่องสำคัญ')); if (m.pass) (S.pass ||= {})[a] = m.pass; if (!ok && k === 'auth') toast('ยังไม่ได้ยืนยันตัวตน'); }
  if (k === 'scan') mod.scan($('#right'));
}
const touch = remount => { const a = cur(); save(a); if (a.draft) { if (S.view === 'labs') $('#left').innerHTML = skeleton(a); ready2(); return; } profile(); shelf(); if (remount) mountMod(); else if (mod) mod.cfg = config(a); };
const ready2 = () => { const a = cur(), ok = !!(a.name.trim() && a.role.trim()); ['#make', '#makeT'].forEach(q => { const b = $(q); if (b) b.disabled = !ok || (q === '#makeT' && !S.sample); }); [[1, ok], [2, !!(S.know[a.id]?.length || a.sets.length)], [3, !!a.train.runs.length]].forEach(([n, d]) => $('#st-' + n)?.classList.toggle('done', d)); };

const shelf = () => { if (S.view === 'collection') dash(); };

/* ฝั่งขวา: 3 ขั้น บอก → ใส่ข้อมูล → เทรน ที่เหลืออยู่ในตั้งค่าเพิ่มเติม */
const SECS = [['who', 'ชนิด ต้นแบบ และข้อห้าม'], ['look', 'หน้าตา'], ['mind', 'นิสัยและวิธีคิด'], ['job', 'ฟังก์ชัน'], ['pol', 'สิทธิ์'], ['api', 'API Keys'], ['export', 'Export']];
function right() {
  const a = cur(), step = (n, t, k) => `<section class="step" id="st-${n}"><div class="sn">${n}</div><div><h2>${t}</h2>${k.map(x => `<div id="s-${x}"></div>`).join('')}</div></section>`;
  $('#right').innerHTML = `<div class="top"><select id="pickA" aria-label="agent ที่กำลังทำ"><option value="">สร้างตัวใหม่</option>${S.agents.map(x => `<option value="${x.id}" ${x.id === a.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><button data-a="pickImport">นำเข้าไฟล์</button><input type="file" id="imp" accept=".json" hidden></div>
  ${step(1, 'บอกว่าอยากได้แบบไหน', ['ai', 'base'])}${step(2, 'ใส่ข้อมูลให้เรียน', ['files'])}${step(3, 'เทรน', ['train'])}
  <details class="more" ${S.more ? 'open' : ''} id="more"><summary>ตั้งค่าเพิ่มเติม</summary>${SECS.map(([k, n]) => `<details class="sec" data-sec="${k}" ${S.os.has(k) ? 'open' : ''}><summary>${n}<span class="mut" id="m-${k}"></span></summary><div id="s-${k}"></div></details>`).join('')}</details>`;
  ['ai', 'base', 'files', 'train', ...SECS.map(x => x[0])].forEach(sec); ready2();
}
function sec(k) {
  const a = cur(), e = $('#s-' + k); if (!e) return; const F = { ai: pAi, base: pBase, who: pWho, files: pFiles, look: pLook, mind: pMind, job: pJob, pol: pPol, train: pTrain, api: pApi, export: pExport }, off = a.draft && ['api', 'export'].includes(k);
  e.innerHTML = off ? '<p class="mut">ใช้ได้หลังกดสร้าง agent</p>' : F[k](a); paint(e); if (['files', 'train', 'base'].includes(k)) ready2();
  const m = $('#m-' + k), t = { who: KINDS[a.kind][0], look: HATS[a.look.hat], job: a.skills.length + ' อย่าง', pol: Object.values(a.policy).filter(Boolean).length + ' จาก 5', api: a.keys.filter(live).length ? a.keys.filter(live).length + ' key' : '' }[k]; if (m) m.textContent = t || '';
}
const opts = (key, o, v) => `<div class="opts">${Object.entries(o).map(([k, n]) => `<button data-a="set" data-k="${key}" data-v="${k}" aria-pressed="${k === v}">${n}</button>`).join('')}</div>`;
const sw = (key, v) => `<div class="sw">${COLORS.map(c => `<button data-a="set" data-k="${key}" data-v="${c}" aria-pressed="${c === v}" aria-label="สี ${c}" style="--c:${c}"></button>`).join('')}</div>`;
const pAi = a => `<div class="ai"><label class="f" for="idea">AI Prompt<textarea id="idea" maxlength="1500" placeholder="${a.draft ? 'เช่น ผู้ช่วยกองถ่าย ใจเย็น คอยเช็กคิวและเตือนทีมก่อนวันถ่าย' : 'บอกว่าอยากปรับอะไร เช่น พูดสั้นลง และเข้มเรื่องงบ'}">${esc(S.idea || '')}</textarea></label><div class="row"><button class="go" data-a="aiAll" ${S.sample && !S.aiOn ? '' : 'disabled'}>${S.aiOn ? 'กำลังเขียน…' : a.draft ? 'ให้ AI เขียนให้ทั้งหมด' : 'ให้ AI ปรับ'}</button>${S.undo?.id === a.id ? '<button data-a="undo">ย้อนกลับ</button>' : ''}</div>${S.sample ? '' : `<p class="mut">${esc(S.aiWhy)}</p>`}${a.draft && starters().length ? `<div class="opts"><span class="mut">เริ่มจาก</span>${starters().map(t => `<button data-a="tpl" data-v="${esc(t.key)}">${esc(t.a.name)}</button>`).join('')}</div>` : ''}</div>`;
const seg = (key, o, v) => `<div class="seg">${Object.entries(o).map(([k, [n, d]]) => `<button data-a="set" data-k="${key}" data-v="${k}" aria-pressed="${k === v}">${n}<small>${d}</small></button>`).join('')}</div>`;
const pBase = a => `<label class="f" for="name">ชื่อ<input id="name" data-f="name" maxlength="40" value="${esc(a.name)}" placeholder="ตั้งชื่อ agent"></label>
  <label class="f" for="role">หน้าที่<textarea id="role" data-f="role" maxlength="1500" placeholder="ทำอะไร ให้ใคร และผลลัพธ์ที่ดีเป็นอย่างไร">${esc(a.role)}</textarea></label><div class="opts"><span class="mut">AI ช่วยเขียน</span>${[['more', 'ขยายให้ชัด'], ['short', 'ทำให้สั้น']].map(([k, n]) => `<button data-a="aiRole" data-v="${k}" ${S.sample && !S.aiOn ? '' : 'disabled'}>${n}</button>`).join('')}</div>
  `;
const pWho = a => `${seg('kind', KINDS, a.kind)}<label class="f" for="person">ต้นแบบ<select id="person">${Object.entries(PEOPLE).map(([k, n]) => `<option value="${k}" ${k === a.person ? 'selected' : ''}>${n}</option>`).join('')}</select></label>${a.person === 'none' ? '' : `<p class="mut">${{ history: 'ใส่ชื่อบุคคล แล้วเลือกแหล่งข้อมูลด้านล่างว่าอยากให้รู้อะไร', fiction: 'เล่าประวัติและวิธีคิดของตัวละครได้เต็มที่', self: 'ใช้กับคนจริงที่ยังมีชีวิต เฉพาะเมื่อเจ้าตัวอนุญาตแล้ว' }[a.person]} ผลงานจะบอกเสมอว่าเป็นแบบจำลอง AI</p>`}<label class="f" for="rules">ข้อห้าม บรรทัดละข้อ<textarea id="rules" data-f="rules" maxlength="1500" class="sm">${esc(a.rules)}</textarea></label><div><button data-a="aiRole" data-v="rules" ${S.sample && !S.aiOn ? '' : 'disabled'}>ให้ AI คิดข้อห้าม</button></div>${tick('id="strict"', a.strict, 'ใช้เฉพาะข้อมูลที่ฉันใส่', 'ไม่เติมข้อเท็จจริงเองจากที่อื่น')}`;
const pLook = a => `<div class="look">${pic(a)}<button data-a="rand">สุ่มหน้าตา</button></div><h3>สีตัว</h3>${sw('look.body', a.look.body)}<h3>สีชุด</h3>${sw('look.suit', a.look.suit)}<h3>สีหมวกและของตกแต่ง</h3>${sw('look.trim', a.look.trim)}<h3>หมวก</h3>${opts('look.hat', HATS, a.look.hat)}<h3>ชุด</h3>${opts('look.outfit', OUTFITS, a.look.outfit)}<h3>ใบหน้า</h3>${opts('look.extra', EXTRAS, a.look.extra)}${a.kind === 'mod' ? `<h3>ของในมือ</h3>${opts('look.tool', TOOLS, a.look.tool)}` : ''}`;
const pMind = a => { const b = a.behaviors[S.sit]; return `${AXES.map(([l, r], i) => `<div class="ax"><span>${l}</span><input type="range" id="ax${i}" data-ax="${i}" min="0" max="100" value="${a.axes[i]}" aria-label="${l} ถึง ${r}"><span>${r}</span></div>`).join('')}${a.kind === 'mod' ? `<h3>เมื่อเจอสถานการณ์</h3>${opts('sit', SITS, S.sit)}<div class="faces">${Object.entries(AG.FACES).map(([k, n]) => `<button data-a="set" data-k="beh.face" data-v="${k}" aria-pressed="${b.face === k}">${face(k, a.look)}${n}</button>`).join('')}</div>${opts('beh.pose', AG.POSES, b.pose)}<label class="f" for="line">คำพูด<input id="line" maxlength="120" value="${esc(b.line)}" placeholder="เว้นว่างได้"></label>` : ''}<label class="f" for="voice">วิธีคิดและน้ำเสียง<textarea id="voice" data-f="voice" class="sm" maxlength="2000" placeholder="คิดอย่างไร ตัดสินใจจากอะไร พูดแบบไหน">${esc(a.voice)}</textarea></label>`; };
const tick = (at, on, n, d) => `<label class="tick"><input type="checkbox" ${at} ${on ? 'checked' : ''}><span>${n}<small>${d}</small></span></label>`;
const pJob = a => Object.entries(SKILLS).filter(([k]) => a.kind === 'mod' || !MODSK.includes(k)).map(([k, [n, d]]) => tick(`id="sk-${k}" data-sk="${k}"`, a.skills.includes(k), n, d)).join('') + `<label class="f" for="group">สายงาน<select id="group" data-f="group">${GROUPS.map(g => `<option ${g === a.group ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></label>`;
const pPol = a => Object.entries(POLICY).map(([k, [n, d]]) => tick(`id="po-${k}" data-po="${k}"`, a.policy[k], n, d)).join('') + '<p class="mut">จ่ายเงินและลบถาวรต้องถามเจ้าของก่อนเสมอ</p>';

/* ไฟล์ */
const GB3 = 3 * 1024 ** 3, PARTS = 40, HIT = { email: 'อีเมล', phone: 'เบอร์', key: 'key', long: 'เลขยาว', dup: 'บรรทัดซ้ำ', bad: 'คำสั่งแอบแฝง' };
const size = n => n >= 1024 ** 3 ? (n / 1024 ** 3).toFixed(2) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(n ? 1 : 0, Math.round(n / 1024)) + ' KB';
const used = id => (S.know[id] || []).reduce((s, k) => s + k.size, 0);
function files(k) { const m = new Map(); k.forEach(s => { const f = s.file || s.id, o = m.get(f) || { id: f, name: s.name.replace(/ \(\d+\/\d+\)$/, ''), size: 0, full: 0, kept: 0, hit: {} }; o.size += s.size; o.full += s.full || s.text.length; o.kept += s.text.length; for (const h in s.hit) o.hit[h] = (o.hit[h] || 0) + Number(s.hit[h]); m.set(f, o); }); return [...m.values()]; }
function pFiles(a) {
  const k = S.know[a.id], u = used(a.id), R = S.reading;
  return `<div class="drop" id="drop">${R ? `<span>กำลังอ่าน ${esc(R.name)} <b id="pct">${R.pct}%</b></span><button data-a="stopRead">หยุด</button>` : `<span>ลากไฟล์มาวาง หรือ <button class="link" data-a="pickFile">เลือกไฟล์</button></span><span class="mut">PDF, Word, CSV, TXT, JSON · ${size(u)} / 3 GB</span>`}<input type="file" id="file" multiple accept=".pdf,.docx,.txt,.md,.csv,.json,.srt" hidden></div>
  ${!k ? S.kErr === a.id ? '<div><p class="warn">โหลดข้อมูลไม่สำเร็จ</p><button data-a="kRetry">ลองใหม่</button></div>' : '<p class="mut">กำลังโหลด…</p>' : files(k).map(s => `<div class="file"><span>${esc(s.name)}<small>${s.size ? size(s.size) + ' · ' : ''}เก็บ ${s.kept.toLocaleString()}${s.full > s.kept ? ` จาก ${s.full.toLocaleString()}` : ''} ตัวอักษร${Object.entries(s.hit).filter(x => x[1] && HIT[x[0]]).map(([h, n]) => ` · ${['dup', 'bad'].includes(h) ? 'ตัด' : 'ปิด'}${HIT[h]} ${n.toLocaleString()}`).join('')}</small></span><button class="link" data-a="delKnow" data-v="${esc(s.id)}">ลบ</button></div>`).join('')}
  ${S.sets?.length ? `<div class="opts"><span class="mut">จาก Library</span>${S.sets.map(x => `<button data-a="useSet" data-v="${x.id}" aria-pressed="${a.sets.includes(x.id)}">${esc(x.name)}</button>`).join('')}</div>` : ''}
  <details class="mini" ${S.find ? 'open' : ''}><summary>ค้นจากเว็บ</summary>${pFind(a)}</details>
  <details class="mini"><summary>วางข้อความ</summary><textarea id="paste" aria-label="ข้อความ"></textarea><button data-a="addText">เพิ่ม</button></details>
  <details class="mini" id="codeD" ${S.codeOpen ? 'open' : ''}><summary>วางโค้ด${a.codes?.length ? ` (${a.codes.length})` : ''}</summary>${pCode(a)}</details>`;
}
/* โค้ดของเจ้าของ: server = agent สั่งรันเองได้ในกล่องแยก · page = รันในหน้าเว็บที่ฝัง Mod */
const CODE0 = { server: "// input = ข้อความที่ agent ส่งมา · ใช้ fetch ได้\nconst n = input.match(/[\\d.]+/g).map(Number);\nreturn n.reduce((a, b) => a + b, 0);", page: "// mod = ตัวละคร · host = กล่องที่อยู่ · ask = ถาม agent\nmod.on(document, 'scroll', () => mod.play('alert', 'เลื่อนไปไหน'));" };
function pCode(a) {
  if (a.draft) return '<p class="mut">ใช้ได้หลังกดสร้าง agent</p>'; const E = S.code?.id === a.id ? S.code : S.code = { id: a.id, name: '', about: '', side: 'server', code: '' };
  return `<div>${a.codes.map(c => `<div class="file"><span><code>${esc(c.name)}</code>${c.about ? ' ' + esc(c.about) : ''}<small>${c.side === 'page' ? 'หน้าเว็บ' : `server · รัน ${c.runs} ครั้ง`}${c.err ? ` · <span class="warn">${esc(c.err)}</span>` : ''}</small></span><button class="link" data-a="codeEdit" data-v="${c.id}">แก้</button><button class="link" data-a="codeDel" data-v="${c.id}">ลบ</button></div>`).join('')}
  ${a.kind === 'mod' ? `<div class="seg2" role="group" aria-label="รันที่ไหน">${[['server', 'server'], ['page', 'หน้าเว็บ']].map(([k, n]) => `<button data-a="codeSide" data-v="${k}" aria-pressed="${E.side === k}">${n}</button>`).join('')}</div>` : ''}
  <div class="two2"><label class="f" for="cname">ชื่อ<input id="cname" data-c="name" maxlength="31" autocapitalize="off" spellcheck="false" value="${esc(E.name)}" placeholder="sum_numbers"></label><label class="f" for="cabout">ใช้เมื่อไร<input id="cabout" data-c="about" maxlength="300" value="${esc(E.about)}" placeholder="รวมตัวเลขในข้อความ"></label></div>
  <textarea id="ccode" data-c="code" class="code" aria-label="โค้ด JavaScript" maxlength="20000" spellcheck="false" placeholder="${esc(CODE0[E.side])}">${esc(E.code)}</textarea>
  <div class="row"><button class="go" data-a="codeSave">บันทึกโค้ด</button>${E.side === 'server' ? `<input id="cin" aria-label="ข้อความทดสอบ" placeholder="ข้อความทดสอบ" value="${esc(E.input || '')}"><button data-a="codeRun">ลองรัน</button>` : '<button data-a="codeRun">ลองในหน้าตัวอย่าง</button>'}</div><pre id="cout" hidden></pre><div id="cview"></div></div>`;
}
async function codeSave(quiet) { const a = cur(), E = S.code; try { if (await flush(a) === false) return; a.codes = (await api('POST', `agents/${a.id}/codes`, E)).codes; S.codeOpen = true; if (!quiet) { S.code = null; sec('files'); toast('บันทึกแล้ว agent ใช้โค้ดนี้ได้ทันที'); } return a.codes.find(c => c.name === E.name); } catch (e) { toast(aiErr(e)); } }
async function codeRun(b) { // หน้าเว็บ: ลองใน iframe ที่แยกจากบัญชี · server: รันจริงในกล่องแยก
  const a = cur(), E = S.code, o = $('#cout'); if (!E.code.trim()) return toast('วางโค้ดก่อน');
  if (E.side === 'page') { const f = document.createElement('iframe'); f.sandbox = 'allow-scripts'; f.title = 'ตัวอย่าง'; f.srcdoc = demoHtml(a, E.code); $('#cview').replaceChildren(f); return; }
  b.disabled = true; E.input = $('#cin').value; o.hidden = false; o.textContent = 'กำลังรัน…'; const c = await codeSave(true); if (c) try { o.textContent = (await api('POST', `agents/${a.id}/codes/${c.id}`, { input: E.input })).out || '(ว่าง)'; } catch (e) { o.textContent = aiErr(e); } else o.hidden = true; b.disabled = false;
}
const DEPTH = { quick: ['เร็ว', 10, 1], deep: ['ลึก', 20, 3], expert: ['ลึกมาก', 30, 5] }, calls = (d, m) => { const [, n, e] = DEPTH[d], b = x => Math.ceil(x / 5), t = n + m; return Math.ceil(n / 4) + b(t) * 2 + e * (1 + b(t * .6) * 2) + b(t * .4) * 2; };
const PIPE = ['เตรียมความรู้', 'สร้างข้อสอบ', 'สอบก่อนเรียน', 'เรียนจากข้อผิด', 'สอบข้อที่ไม่เคยเห็น', 'บันทึก'];
function pTrain(a) {
  const T = S.train?.id === a.id ? S.train : null, r = a.train.runs[0], on = T?.on, ep = T?.epochs || r?.epochs || [];
  const bars = ep.length ? `<h3>คะแนนชุดฝึกแต่ละรอบ</h3><div class="bars">${ep.map(e => `<div class="${e.keep === false ? 'no' : ''}" style="height:${Math.max(3, Number(e.score) || 0)}%"><b>${Number(e.score) || 0}</b></div>`).join('')}</div><div class="barx">${ep.map(e => `<span>${Number(e.n) ? 'รอบ ' + Number(e.n) : 'ก่อนเรียน'}${e.keep === false ? '<br>ไม่ใช้' : ''}</span>`).join('')}</div>` : '';
  const ex = a.train.exam;
  const dep = `<div class="seg2" role="group" aria-label="ความลึก">${Object.entries(DEPTH).map(([k, d]) => `<button data-a="set" data-k="depth" data-v="${k}" aria-pressed="${S.depth === k}">${d[0]}</button>`).join('')}</div>`, qn = mineQ(a.train.mine).length + setQ(a).length, info = `<p class="mut">${S.sample ? `${DEPTH[S.depth][1] + qn} ข้อ · ${DEPTH[S.depth][2]} รอบ · เรียก Claude ~${calls(S.depth, qn)} ครั้ง` : esc(S.aiWhy)}</p>`;
  const own = `<details class="mini" ${S.mineOpen ? 'open' : ''} id="mineD"><summary>ใส่ข้อสอบของคุณเอง${mineQ(a.train.mine).length ? ` (${mineQ(a.train.mine).length})` : ''}</summary><textarea id="mine" class="sm" aria-label="ข้อสอบของคุณเอง" maxlength="8000" placeholder="บรรทัดละข้อ เช่น ลูกค้าขอส่วนลด 30% => ส่งต่อหัวหน้าทีมขาย">${esc(a.train.mine || '')}</textarea></details>`;
  if (a.draft) return `${dep}<div class="row"><button class="go big" id="makeT" data-a="makeT">สร้างและเริ่มเทรน</button><button id="make" data-a="make">สร้างอย่างเดียว</button></div>${info}${own}`;
  const none = S.know[a.id] && !S.know[a.id].length && !a.sets.length, d = r ? Number(r.after) - Number(r.before) : 0;
  return `${T ? `<ol class="pipe">${PIPE.map((p, i) => `<li class="${i < T.at || !on && !T.err ? 'done' : i === T.at ? 'now' : ''}">${p}</li>`).join('')}</ol><p role="status">${esc(T.msg)}</p>` : ''}
  ${on ? '<div><button data-a="stop">หยุดเทรน</button></div>' : `${r ? `<div class="score"><div><div class="num" id="after">${Number(r.after)}<small>/100</small></div></div><p>${d > 0 ? `เก่งขึ้น ${d} คะแนน จาก ${Number(r.before)}` : 'รอบล่าสุดยังไม่เก่งขึ้น จึงใช้คำสอนเดิม'}${none ? '<br>ใส่ข้อมูลก่อนจะเก่งขึ้นได้มากกว่า' : ''}</p></div>` : none ? '<p class="mut">ยังไม่มีข้อมูล</p>' : ''}${dep}<div><button class="go big" data-a="train" ${S.sample && S.know[a.id] ? '' : 'disabled'}>${a.running ? 'ทำการเทรนที่ค้างไว้ต่อ' : r ? 'เทรนต่อ' : 'เริ่มเทรน'}</button></div>${info}${own}`}
  ${!on && (r || ex.length) || ep.length ? `<details class="mini" id="trD" ${S.trOpen ? 'open' : ''}><summary>ดูรายละเอียดการเทรน</summary><div class="stack">${bars}${r && !on ? `<p class="mut">${r.wtl ? `เทียบแบบปิดชื่อ ${Number(r.test)} ข้อที่ไม่ได้ใช้ตอนเรียน: ดีขึ้น ${Number(r.wtl[0])} เท่าเดิม ${Number(r.wtl[1])} แย่ลง ${Number(r.wtl[2])}${r.drop ? ' จึงไม่ใช้คำสอนใหม่' : ''}` : `วัดจากข้อสอบ ${Number(r.test)} ข้อที่ไม่ได้ใช้ตอนเรียน`}</p>` : ''}
  ${!on && a.train.lessons.length ? `<h3>สิ่งที่เรียนรู้</h3>${a.train.lessons.map((l, i) => `<div class="file"><span>${esc(l)}</span><button class="link" data-a="delLesson" data-v="${i}">ลบ</button></div>`).join('')}` : ''}
  ${!on && ex.length ? `<h3>ข้อสอบและคำตอบ</h3>${ex.map(x => `<div class="file"><span>${esc(x.q)}<small>${esc(x.ans)}</small><small>${x.scene ? 'ฉาก: ' + esc(x.scene) + ' · ' : ''}${x.set === 'test' ? 'ข้อสอบจริง' : 'ชุดฝึก'} · ${x.score == null ? 'ไม่ได้คะแนน' : Number(x.score) + '/10'} · ${esc(x.why)}</small></span></div>`).join('')}` : ''}</div></details>` : ''}`;
}

const FILES = a => ({ ...(a.kind === 'mod' ? { mod: [slug(a) + '.mod.js', () => modJs(a)] } : {}), api: ['client.mjs', () => clientJs(a, location.origin)], json: [slug(a) + '.agent.json', () => agentJson(a)], md: ['AGENT.md', () => buildPrompt(a)] });
function pExport(a) {
  const k = FILES(a)[S.tab] ? S.tab : Object.keys(FILES(a))[0];
  return `<div class="row"><button class="go" data-a="zip">ดาวน์โหลดทั้งชุด (.zip)</button><button data-a="dlJson">เฉพาะ agent.json</button></div>${tick('id="withK"', !S.noK, 'แนบข้อมูลไปด้วย', 'เอาออกถ้าจะส่งไฟล์ให้คนนอกทีม')}
  <div class="opts">${Object.entries(FILES(a)).map(([x, f]) => `<button data-a="tab" data-v="${x}" aria-pressed="${x === k}">${f[0]}</button>`).join('')}</div><pre id="code">${esc(FILES(a)[k][1]())}</pre><button data-a="copy">คัดลอกโค้ด</button>`;
}

/* ---------- AI ช่วยเขียน ---------- */
const AIF = ['kind', 'person', 'voice', 'name', 'tag', 'group', 'look', 'axes', 'role', 'rules', 'skills', 'behaviors'];
const snap = a => S.undo = { id: a.id, v: JSON.parse(JSON.stringify(Object.fromEntries(AIF.map(k => [k, a[k]])))) };
function apply(a, d) { const n = norm({ ...a, ...Object.fromEntries(AIF.filter(k => d?.[k] != null).map(k => [k, k === 'behaviors' || k === 'look' ? { ...a[k], ...d[k] } : d[k]])) }, AG); AIF.forEach(k => a[k] = n[k]); }
async function ai(fn) { const a = cur(); if (S.aiOn) return; S.aiOn = true; sec('ai'); sec('base'); sec('who'); try { const d = await fn(a); snap(a); apply(a, d); if (cur() === a) save(a); toast('เขียนให้แล้ว แก้ต่อหรือย้อนกลับได้'); S.idea = ''; } catch (e) { toast(aiErr(e)); } finally { S.aiOn = false; if (S.view === 'labs' && S.open && cur() === a) { right(); if (a.draft) left(); else touch(true); } } }
const aiAll = () => { const idea = (S.idea || '').trim(); if (!idea) return toast('พิมพ์ก่อนว่าอยากได้แบบไหน'); ai(async a => (await askAi('design', { idea, draft: !!a.draft, agent: wire(a) })).d); };
const aiRole = mode => { const a = cur(); if (!a.role.trim() && !a.name.trim()) return toast('ใส่ชื่อหรือหน้าที่คร่าว ๆ ก่อน'); ai(async () => (await askAi('role', { mode, name: a.name, role: a.role, rules: a.rules })).d); };
async function work(a, q) { // Agentics ตอบเป็นแชต ไม่มีตัวละคร
  S.asking = true; const T = S.talk[a.id] ||= [], r = { t: 'กำลังคิด…' }, old = T.slice(-8); T.push({ me: 1, t: q }, r); talk(); const show = () => { if (cur() === a) talk(); };
  try { await flush(a); r.t = (await askAi('chat', { agent: a.id, q, old })).text; } catch (e) { r.t = aiErr(e); } finally { S.asking = false; show(); }
}
async function chat(q) {
  const a = cur(), m = mod; if (!q || S.asking) return; if (a.kind === 'agent') return work(a, q); S.asking = true; m.pose = 'write'; m.face = 'doubt'; m.until = Infinity; m.say('กำลังคิด…', 1e5);
  try {
    await flush(a); const acts = a.policy.run ? a.skills.filter(k => ['lock', 'auth', 'scan'].includes(k)) : [], r = await askAi('chat', { agent: a.id, q });
    if (mod !== m) return; m.until = 0; m.play(Object.hasOwn(SITS, r?.situation) ? r.situation : 'greet', String(r?.say || '…'));
    if (acts.includes(r?.action)) setTimeout(() => mod === m && act(r.action), 2600);
  } catch (e) { if (mod === m) { m.until = 0; m.play('wrong', aiErr(e)); } } finally { S.asking = false; }
}
/* เทรน: server ออกข้อสอบ สอบ และตรวจ หน้านี้สั่งทำขั้นต่อไปและแสดงผลเท่านั้น */
const wait = (t, sig) => new Promise((ok, no) => { const x = setTimeout(ok, t); sig.addEventListener('abort', () => { clearTimeout(x); no(new DOMException('', 'AbortError')); }); });
async function train(resume) {
  const a = cur(); if (S.train?.on) return toast('กำลังเทรนอยู่ รอให้จบก่อน'); const ctl = new AbortController(), T = S.train = { id: a.id, on: true, at: 0, msg: 'กำลังเตรียมความรู้', epochs: [], ctl, run: resume || null };
  const upd = d => { Object.assign(T, { at: d.at, msg: d.msg, epochs: d.epochs || T.epochs }); if (S.open && S.cur === a.id && S.view === 'labs') { sec('train'); if (!T.on) { sec('export'); profile(); } } if (S.cur === a.id && mod && !mod.ov && T.on) { mod.pose = 'write'; mod.face = 'grit'; mod.until = Date.now() + 9e4; } };
  upd(T); let miss = 0, r;
  try {
    if (!resume) { if (await flush(a) === false) throw new ApiErr(0, { say: 'บันทึก agent ไม่สำเร็จ จึงยังไม่เริ่มเทรน' }); r = await api('POST', `agents/${a.id}/train`, { depth: S.depth }, ctl.signal); T.run = a.running = r.id; upd(r); } else r = { status: 'running' };
    while (r.status === 'running') { try { r = await api('POST', `agents/${a.id}/train/${T.run}`, {}, ctl.signal); miss = 0; if (r.status === 'running') upd(r); if (r.busy) await wait(3000, ctl.signal); } catch (e) { if (e.name === 'AbortError' || (e.status && e.status < 500) || ++miss > 4) throw e; await wait(3000 * miss, ctl.signal); } }
    T.on = false; a.running = null; if (r.status !== 'done') { T.err = r.status === 'failed'; return upd({ at: r.at, msg: r.status === 'failed' ? r.msg + ' ของเดิมไม่ถูกเปลี่ยน' : 'หยุดแล้ว ของเดิมไม่ถูกเปลี่ยน', epochs: r.epochs }); }
    if (r.agent) { const n = load(r.agent); a.train = n.train; a.ver = n.ver; } upd(r);
    if (r.improved && S.open && S.view === 'labs' && S.cur === a.id) { party(); countUp($('#after'), r.before, r.after); } if (S.cur === a.id && mod) { mod.cfg = config(a); mod.until = 0; play(r.improved ? 'ok' : 'long'); }
  } catch (e) { T.on = false; T.err = true; if (mod) mod.until = 0; if (e.name === 'AbortError') { try { await api('DELETE', `agents/${a.id}/train/${T.run}`); } catch { } a.running = null; } upd({ at: T.at, msg: aiErr(e) + (a.running ? ' กดทำต่อได้ ผลที่ทำไปแล้วยังอยู่' : ' ของเดิมไม่ถูกเปลี่ยน') }); }
}

/* ---------- แหล่งข้อมูล: เจ้าของเลือกเองว่าให้รู้อะไร ---------- */
function pFind(a) {
  const F = S.find?.id === a.id ? S.find : null;
  return `<div><div class="ask"><input id="topic" aria-label="เรื่องที่อยากค้น" maxlength="200" value="${esc(S.topic ?? (a.person !== 'none' ? a.name : ''))}" placeholder="เช่น ประวัติและวิธีคิดของ Leonardo da Vinci"><button data-a="findSrc" ${S.web && !F?.on ? '' : 'disabled'}>${F?.on ? 'กำลังค้น…' : 'ค้นหา'}</button></div>${S.web ? '' : '<p class="mut">' + esc(S.aiWhy) + '</p>'}
  ${F?.list ? F.list.map((x, i) => `<label class="src"><input type="checkbox" data-src="${i}"><span>${esc(x.fact)}<br>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title || x.url)}</a>` : '<span class="mut">ไม่มีลิงก์ ตรวจก่อนใช้</span>'}</span></label>`).join('') + '<div class="row"><button class="go" data-a="addSrc">เพิ่มเฉพาะที่เลือก</button></div>' : ''}</div>`;
}
async function findSrc(b) {
  const a = cur(), q = $('#topic').value.trim(); if (!q) return toast('ใส่เรื่องที่อยากค้นก่อน'); S.topic = q; S.find = { id: a.id, on: true }; sec('files');
  try {
    const r = await askAi('find', { topic: q, person: a.person !== 'none' }); S.find = { id: a.id, list: r.list }; if (!S.find.list.length) toast('ไม่พบแหล่งข้อมูล ลองเปลี่ยนคำค้น');
  } catch (e) { S.find = null; toast(aiErr(e)); }
  if (cur() === a && S.view === 'labs') sec('files');
}
async function addSrc() {
  const a = cur(), p = $$('[data-src]').filter(x => x.checked).map(x => S.find.list[x.dataset.src]); if (!p.length) return toast('เลือกอย่างน้อย 1 ข้อ');
  const t = p.map(x => `${x.fact}\nที่มา: ${x.title} ${x.url}`).join('\n\n'); try { await addKnow('แหล่งจากเว็บ: ' + (S.topic || ''), (async function* () { yield t; })(), new Blob([t]).size); S.find = null; sec('files'); if (a.draft) left(); else sec('train'); toast(`เพิ่ม ${p.length} ข้อแล้ว`); } catch (e) { toast(e.message); }
}

/* ---------- API Keys: เห็น key เต็มครั้งเดียว เก็บแค่ hash ---------- */
const live = k => !k.off && (!k.exp || k.exp > Date.now());
const scN = x => x === '*' ? 'ทุกความสามารถ' : scopeName(x), snippet = k => `<script type="module" src="${location.origin}/ghola/embed.js" data-key="${k}"></` + 'script>';
async function makeKey(a, name, o) { // o = { scopes, days } หรือ { origins, cap, days } สำหรับหน้าเว็บ
  let r; try { if (await flush(a) === false) return; r = await api('POST', `agents/${a.id}/keys`, { name, ...o }); } catch (e) { return toast(aiErr(e)); } const k = r.secret, page = !!o.origins; a.keys = r.keys; if (S.view === 'labs') sec('api');
  const d = $('#keyDlg'); d.innerHTML = `<div class="look">${pic(a)}<div><h2>${esc(a.name)}</h2><p class="mut">${esc(name)}${page ? ' · ' + esc(o.origins.join(', ')) : ''}</p></div></div>${page ? `<textarea id="secret" readonly aria-label="โค้ดฝังหน้าเว็บ" class="code sm">${esc(snippet(k))}</textarea>` : `<input id="secret" readonly aria-label="API Key" value="${k}">`}<p>แสดงครั้งเดียว ${page ? 'วางก่อน &lt;/body&gt;' : 'วางในแอปที่จะใช้ตัวนี้ · QUARK: Agents › Import › API key'}</p><div class="row"><button class="go" data-a="keyCopy">คัดลอก</button><button data-a="keyDone">เก็บแล้ว</button></div>`; paint(d); if (!d.open) d.showModal(); if (name === 'หลัก') { party(); d.classList.add('hop'); } else { d.classList.remove('hop'); party($('#secret')); }
}
function pApi(a) {
  const page = S.keyT === 'page', fns = [['', 'ตามหน้าที่'], ...a.skills.filter(k => WORK[k]).map(k => [k, SKILLS[k][0]]), ...a.codes.filter(c => c.side === 'server').map(c => ['code:' + c.name, c.name])];
  return `${a.keys.map(k => `<div class="file"><span>${esc(k.name)} <span class="mut">••••${esc(k.last4)}</span><small>${k.off ? 'ยกเลิกแล้ว' : !live(k) ? 'หมดอายุแล้ว' : [k.origins.length ? k.origins.map(o => esc(o.replace('https://', ''))).join(', ') : k.scopes.includes('*') ? 'อัปเดตตาม Lab' : k.scopes.length + ' สิทธิ์ คงที่', k.exp ? 'ถึง ' + day(k.exp) : ''].filter(Boolean).join(' · ')}</small></span><button class="link" data-a="keyOff" data-v="${esc(k.id)}">${k.off ? 'ลบ' : 'ยกเลิก'}</button></div>`).join('')}
  <h3>สร้าง key</h3><div class="seg2" role="group" aria-label="ใช้ที่ไหน">${[['server', 'แอปอื่น'], ['page', 'หน้าเว็บ']].map(([k, n]) => `<button data-a="keyT" data-v="${k}" aria-pressed="${page === (k === 'page')}">${n}</button>`).join('')}</div>
  <div class="two2"><label class="f" for="kname">ชื่อ<input id="kname" maxlength="40" placeholder="${page ? 'เว็บหลัก' : 'แอปของฉัน'}"></label><label class="f" for="kexp">หมดอายุ<select id="kexp"><option value="0">ไม่หมดอายุ</option><option value="30">30 วัน</option><option value="90">90 วัน</option><option value="365">1 ปี</option></select></label></div>
  ${page ? `<div class="two2"><label class="f" for="korg">เว็บที่อนุญาต<input id="korg" inputmode="url" autocapitalize="off" placeholder="hooseofficial.site"></label><label class="f" for="kcap">ครั้งต่อวัน<input id="kcap" type="number" min="1" max="100000" value="200"></label></div><p class="warn">คนที่เข้าเว็บถามข้อมูลที่สอนไว้ และทำให้ agent รันโค้ดของคุณได้</p>` : `<details class="mini"><summary>เลือกสิทธิ์เอง</summary><div class="sc">${SCOPES(a).map(x => `<label><input type="checkbox" data-sc="${x}">${x.startsWith('ws:') ? 'สิทธิ์: ' : ''}${scopeName(x)}</label>`).join('')}</div></details>`}<div><button data-a="keyNew">สร้าง</button></div>
  <details class="mini"><summary>ลองเรียก</summary><div><input id="tkey" type="password" autocomplete="off" aria-label="API Key" placeholder="hoose_ag_…"><div class="two2"><select id="tfn" aria-label="ฟังก์ชัน">${fns.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('')}</select><button data-a="apiTry" ${S.sample ? '' : 'disabled'}>เรียก</button></div><textarea id="tin" class="sm" aria-label="ข้อความที่ส่ง"></textarea><pre id="tout" hidden></pre></div></details>`;
}
async function apiTry(b) { // เรียก API จริงเหมือนแอปอื่น
  const o = $('#tout'), fn = $('#tfn').value, q = $('#tin').value.trim(), key = $('#tkey').value.trim(); if (!q || !key) return toast('ใส่ key และข้อความก่อน'); b.disabled = true; o.hidden = false; o.textContent = 'กำลังเรียก…'; await flush(cur());
  try { const r = await fetch('/api/ghola/v1/agent', { method: 'POST', credentials: 'omit', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ ...(fn ? { fn } : {}), input: q }) }); o.textContent = r.status + '\n' + JSON.stringify(await r.json(), null, 2); } catch { o.textContent = 'ต่อระบบไม่ได้ ลองใหม่อีกครั้ง'; } finally { b.disabled = false; }
}

/* ---------- Library: ชุดข้อมูลที่ label แล้ว ----------
   แถว = [ข้อความ, label, ตรวจแล้ว 1/0] · 30% ของแถวกันไว้เป็นข้อสอบ ไม่ให้ agent เห็นตอนเรียน */
const nrows = r => (Array.isArray(r) ? r : []).filter(x => Array.isArray(x) && x[0]).slice(0, SETMAX).map(x => [str(x[0], 600), str(x[1], 600), x[2] ? 1 : 0]);
const nset = s => ({ id: str(s.id, 40), name: str(s.name, 80) || 'ชุดข้อมูล', desc: str(s.desc, 400), type: s.type === 'qa' ? 'qa' : 'class', n: Number(s.n) || 0, todo: Number(s.todo) || 0, top: (Array.isArray(s.top) ? s.top : []).slice(0, 6).map(t => ({ l: str(t?.l, 60), n: Number(t?.n) || 0 })), kinds: Number(s.kinds) || 0, parts: Number(s.parts) || 1, at: Number(s.at) || 0, pubAt: Number(s.pubAt) || 0, from: s.from ? { by: str(s.from.by, 40), name: str(s.from.name, 80) } : null });
const setBy = id => S.sets?.find(s => s.id === id) || S.pubSets.find(s => s.key === id);
async function rowsOf(id) { if (S.rows[id]) return S.rows[id]; const s = setBy(id); if (!s) return []; return S.rows[id] = nrows((await api('GET', s.key ? 'community/sets/' + s.id : 'sets/' + id)).rows); }
const setT = {};
function saveSet(s, now) {
  const rows = S.rows[s.id]; if (rows) Object.assign(s, meta(rows)); s.at = Date.now(); clearTimeout(setT[s.id]);
  const go = () => { delete setT[s.id]; return push('s' + s.id, () => api('PUT', 'sets/' + s.id, { name: s.name, desc: s.desc, from: s.from, rows: S.rows[s.id] })); };
  if (now) return go(); setT[s.id] = setTimeout(go, 800);
}
function cleanRows(raw) { const seen = new Set(), out = []; let cut = 0; for (const [t, l] of raw) { const c = clean(String(t ?? '').replace(/\s*\n\s*/g, ' ')).text.slice(0, 600), b = clean(String(l ?? '').replace(/\s*\n\s*/g, ' ')).text.slice(0, 600); if (!c || seen.has(c)) { cut++; continue; } seen.add(c); out.push([c, b, b ? 1 : 0]); if (out.length >= SETMAX) break; } return { rows: out, cut }; }
async function newSet(name, desc, raw, from) { const { rows, cut } = cleanRows(raw); if (!rows.length) throw Error('ไม่พบข้อมูลที่ใช้ได้'); if (new Blob([JSON.stringify(rows)]).size > 3e6) throw Error('ชุดนี้ใหญ่เกินไป แบ่งเป็นหลายชุด'); const s = { id: newId(), name: str(name, 80), desc: str(desc, 400), from: from || null }; Object.assign(s, meta(rows), { at: Date.now() }); await api('PUT', 'sets/' + s.id, { name: s.name, desc: s.desc, from: s.from, rows }); S.rows[s.id] = rows; S.sets.unshift(s); S.set = s.id; S.view = 'library'; render(); party($('.dhead') || $('#main')); toast(`เพิ่ม ${rows.length.toLocaleString()} แถวแล้ว${cut ? ` · ตัดแถวซ้ำหรือว่าง ${cut.toLocaleString()}` : ''}`); return s; }
function csv(t) { const d = (t.split('\n')[0].match(/\t/g) || []).length > (t.split('\n')[0].match(/,/g) || []).length ? '\t' : ',', out = []; let r = [], c = '', q = false; for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === '"' && !c) q = true; else if (ch === d) { r.push(c); c = ''; } else if (ch === '\n') { r.push(c.replace(/\r$/, '')); out.push(r); r = []; c = ''; } else c += ch; } if (c || r.length) { r.push(c); out.push(r); } return out.filter(x => x.some(y => y.trim())); }
const COLT = /^(text|ข้อความ|question|q|input|prompt|คำถาม|message|sentence)$/i, COLL = /^(label|labels|ป้าย|หมวด|หมวดหมู่|category|class|intent|answer|a|output|คำตอบ|completion|response)$/i;
function parseSet(name, t) {
  t = t.replace(/^\ufeff/, ''); const x = name.split('.').pop().toLowerCase(), pickO = o => { if (Array.isArray(o)) return [o[0], o[1]]; if (o?.messages) return [o.messages.find(m => m.role === 'user')?.content, o.messages.find(m => m.role === 'assistant')?.content]; const k = Object.keys(o || {}); return [o[k.find(y => COLT.test(y)) ?? k[0]], o[k.find(y => COLL.test(y)) ?? k[1]]]; };
  if (x === 'jsonl' || x === 'json') { let j; try { j = JSON.parse(t); } catch { j = t.split('\n').filter(l => l.trim()).map(l => JSON.parse(l)); } return (Array.isArray(j) ? j : j.rows || j.data || [j]).map(pickO); }
  if (x === 'csv' || x === 'tsv') { const r = csv(t), h = r[0].map(y => y.trim()), a = h.findIndex(y => COLT.test(y)), b = h.findIndex(y => COLL.test(y)), head = a >= 0 || b >= 0, ia = a >= 0 ? a : b === 0 ? 1 : 0, ib = b >= 0 ? b : ia === 0 ? 1 : 0; return (head ? r.slice(1) : r).map(y => [y[ia], y[ib]]); }
  return t.split('\n').map(l => l.split('=>')).map(p => [p[0], p.slice(1).join('=>')]);
}
/* ตรวจความสม่ำเสมอของ label: เทรน Naive Bayes ในเครื่องแบบ 5 ส่วน แล้วดูว่าทายส่วนที่ไม่เคยเห็นถูกไหม */
function quality(rows) {
  const D = rows.map((r, i) => ({ i, l: r[1], k: [...new Set(AG.tokens(r[0]))] })).filter(d => d.l).slice(0, 3000), L = tally(rows).map(x => x[0]); if (D.length < 20 || L.length < 2) return null; let ok = 0; const odd = [], at = {}; D.forEach(d => { at[d.l] = (at[d.l] ?? -1) + 1; d.f = at[d.l] % 5; });
  for (let f = 0; f < 5; f++) { const C = Object.fromEntries(L.map(l => [l, { n: 0, t: 0, m: new Map() }])), V = new Set(); for (const d of D) if (d.f !== f) { const c = C[d.l]; c.n++; for (const k of d.k) { c.m.set(k, (c.m.get(k) || 0) + 1); c.t++; V.add(k); } }
    for (const d of D) if (d.f === f) { const s = L.filter(l => C[l].n).map(l => [l, Math.log(C[l].n) + d.k.reduce((a, k) => V.has(k) ? a + Math.log(((C[l].m.get(k) || 0) + .5) / (C[l].t + .5 * V.size)) : a, 0)]).sort((a, b) => b[1] - a[1]); if (s[0][0] === d.l) ok++; else odd.push({ i: d.i, g: s[0][0], m: s[0][1] - (s.find(x => x[0] === d.l)?.[1] ?? -99) }); } }
  return { acc: Math.round(ok / D.length * 100), base: Math.round(Math.max(...L.map(l => D.filter(d => d.l === l).length)) / D.length * 100), n: D.length, odd: odd.sort((a, b) => b.m - a.m).slice(0, 8) };
}
const agentOf = id => S.agents.find(a => a.id === id) || (S.draft?.id === id ? S.draft : null);
const setsOf = a => (a?.sets || []).filter(id => S.rows[id] && setBy(id));
const setChunks = a => setsOf(a).flatMap(id => rowChunks(setBy(id).name, S.rows[id])), setQ = a => setsOf(a).flatMap(id => rowExam(S.rows[id])).slice(0, 38);
const setCard = (s, k) => `<button class="slot set" data-a="setOpen" data-v="${esc(k)}"><span class="t">${esc(s.name)}</span><span class="mut">${s.type === 'qa' ? 'ถาม-ตอบ' : `${s.kinds} label`} · ${s.n.toLocaleString()} แถว</span><span class="chips">${s.type === 'qa' ? '' : s.top.slice(0, 4).map(t => `<span>${esc(t.l)}</span>`).join('')}</span><span class="mut">${s.by ? 'โดย ' + esc(s.by) : (pubSet(s.id) ? 'Public' : 'Private') + (s.todo ? ` · รอตรวจ ${s.todo.toLocaleString()}` : '')}</span></button>`;
function library(M) {
  if (S.set) { if (setBy(S.set)) return setPage(M); S.set = null; }
  const pub = S.pubSets.filter(s => !s.mine);
  M.innerHTML = `<div class="row"><h1>Library</h1><span class="grow"></span><button class="go" data-a="setFile">นำเข้าไฟล์</button><input type="file" id="setf" accept=".csv,.tsv,.json,.jsonl,.txt" hidden></div>
  <section><h2>ของฉัน</h2><div class="slots">${S.sets.map(s => setCard(s, s.id)).join('')}${'<div class="slot none"><i></i></div>'.repeat(Math.max(0, 6 - S.sets.length))}</div></section>
  <section><h2>สาธารณะ</h2><div class="slots">${pub.map(s => setCard(s, s.key)).join('')}</div>${pub.length ? '' : `<p class="mut">${!S.libOn ? 'กำลังโหลด…' : S.libErr ? esc(S.libErr) : 'ยังไม่มีใครแบ่งปันชุดข้อมูล'}</p>`}</section>`;
}
function setPage(M) {
  const s = setBy(S.set), mine = S.sets.includes(s), R = S.rows[S.set]; if (!R) { M.innerHTML = '<p class="mut">กำลังโหลด…</p>'; rowsOf(S.set).then(() => S.view === 'library' && render()).catch(() => { toast('โหลดชุดข้อมูลไม่สำเร็จ'); S.set = null; render(); }); return; }
  const t = tally(R), un = R.filter(r => !r[1]).length, rev = R.filter(r => r[1] && !r[2]).length, max = t[0]?.[1] || 1, F = S.setF || '', idxs = R.map((r, i) => i).filter(i => !F || (F === '?' ? !R[i][1] || !R[i][2] : R[i][1] === F)), pg = Math.min(S.setP || 0, Math.max(0, Math.ceil(idxs.length / 50) - 1)), Q = S.q8?.id === S.set ? S.q8.r : undefined, qa = s.type === 'qa';
  M.innerHTML = `<button class="link start0" data-a="setBack">กลับไป Library</button>
  <div class="row dhead"><div>${mine ? `<input id="setname" aria-label="ชื่อชุดข้อมูล" maxlength="80" value="${esc(s.name)}">` : `<h1>${esc(s.name)}</h1>`}<p class="mut">${qa ? 'ถาม-ตอบ' : t.length + ' label'} · ${R.length.toLocaleString()} แถว${s.by ? ' · โดย ' + esc(s.by) : ''}${s.from ? ` · จาก ${esc(s.from.name)}` : ''}</p></div><span class="grow"></span>${mine ? visSet(s) : `<button class="go" data-a="setFork">เก็บใน Library ของฉัน</button>`}</div>${s.desc && !mine ? `<p>${esc(s.desc)}</p>` : ''}
  <div class="lab"><section class="stack"><div class="row"><select id="setfil" aria-label="กรองตาม label" style="width:auto;max-width:240px"><option value="">ทุกแถว</option>${un + rev ? `<option value="?" ${F === '?' ? 'selected' : ''}>รอตรวจ (${un + rev})</option>` : ''}${qa ? '' : t.slice(0, 60).map(([l, n]) => `<option value="${esc(l)}" ${F === l ? 'selected' : ''}>${esc(l)} (${n})</option>`).join('')}</select><span class="grow"></span>${mine && rev ? `<button data-a="setOk">ยืนยัน label ทั้งหมด</button>` : ''}</div>
    <div class="rows">${idxs.slice(pg * 50, pg * 50 + 50).map(i => `<div class="rw"><span>${esc(R[i][0])}</span>${mine ? `<input data-row="${i}" aria-label="label ของแถวนี้" ${qa ? '' : 'list="labs"'} maxlength="600" value="${esc(R[i][1])}" placeholder="ใส่ label">` : `<span class="mut">${esc(R[i][1])}</span>`}${mine ? `<button class="link" data-a="rowDel" data-v="${i}" aria-label="ลบแถว">ลบ</button>` : ''}${R[i][1] && !R[i][2] ? '<small class="mut">AI ใส่ให้ ยังไม่ตรวจ</small>' : ''}</div>`).join('') || '<p class="mut">ไม่มีแถว</p>'}</div><datalist id="labs">${qa ? '' : t.slice(0, 60).map(([l]) => `<option value="${esc(l)}">`).join('')}</datalist>
    ${idxs.length > 50 ? `<div class="row"><button data-a="setPg" data-v="${pg - 1}" ${pg ? '' : 'disabled'}>ก่อนหน้า</button><span class="mut">${pg + 1} จาก ${Math.ceil(idxs.length / 50)}</span><button data-a="setPg" data-v="${pg + 1}" ${(pg + 1) * 50 < idxs.length ? '' : 'disabled'}>ถัดไป</button></div>` : ''}</section>
  <section class="stack">${mine ? `<h2>ใช้สอน agent</h2>${S.agents.length ? `<div class="opts">${S.agents.map(a => `<button data-a="setUse" data-v="${a.id}" aria-pressed="${a.sets.includes(S.set)}">${esc(a.name)}</button>`).join('')}</div><p class="mut">ใช้ 70% เป็นตัวอย่างให้เรียน และกัน 30% ไว้เป็นข้อสอบ</p>` : '<p class="mut">ยังไม่มี agent สร้างได้ที่ Labs</p>'}` : '<p class="mut">เก็บใน Library ของคุณก่อน จึงใช้สอน agent ได้</p>'}
    ${qa ? '' : `<h2>จำนวนต่อ label</h2><div class="hbars">${t.slice(0, 12).map(([l, n]) => `<div title="${esc(l)}: ${n} แถว"><span>${esc(l)}</span><i style="width:${n / max * 100}%"></i><b>${n.toLocaleString()}</b></div>`).join('')}</div>${t.length > 12 ? `<p class="mut">และอีก ${t.length - 12} label</p>` : ''}<h2>ตรวจความสม่ำเสมอ</h2><p class="mut">เทรนตัวแยกหมวดเล็ก ๆ ในเครื่องคุณ เพื่อหา label ที่อาจใส่ผิด ไม่เรียก Claude</p>${Q === undefined ? '' : Q ? `<p><b>ทายถูก ${Q.acc}%</b> จาก ${Q.n.toLocaleString()} แถว ถ้าเดาหมวดที่มีมากสุดทุกครั้งจะได้ ${Q.base}%${Q.n < 100 ? ' ข้อมูลยังน้อย ตัวเลขแกว่งได้มาก' : ''}</p>${Q.odd.map(o => R[o.i] ? `<div class="file"><span>${esc(R[o.i][0])}<small>ใส่ไว้ ${esc(R[o.i][1])} · ตัวแยกหมวดคิดว่า ${esc(o.g)}</small></span></div>` : '').join('')}` : '<p>ต้องมีอย่างน้อย 20 แถวและ 2 label</p>'}<div><button data-a="setCheck">ตรวจ label</button></div>`}
    ${mine && un ? `<h2>ให้ AI ช่วย label ${un.toLocaleString()} แถว</h2><label class="f" for="ailabs">label ที่ใช้ได้ คั่นด้วยจุลภาค<input id="ailabs" maxlength="600" value="${esc(t.slice(0, 20).map(x => x[0]).join(', '))}"></label><div><button class="go" data-a="setAi" ${S.sample && !S.labOn ? '' : 'disabled'}>${S.labOn ? 'กำลังทำ…' : 'เริ่ม label'}</button></div><p class="mut">ครั้งละไม่เกิน 400 แถว แถวที่ AI ใส่ให้จะยังไม่ถูกใช้จนกว่าคุณจะยืนยัน</p>` : ''}
    ${mine ? `<label class="f" for="setdesc">คำอธิบาย<textarea id="setdesc" class="sm" maxlength="400">${esc(s.desc)}</textarea></label>` : ''}<div class="row"><button data-a="setDl" data-v="csv">ดาวน์โหลด CSV</button><button data-a="setDl" data-v="jsonl">JSONL</button>${mine ? `<button class="bad" data-a="setDel">${S.delS === s.id ? 'ยืนยันลบ' : 'ลบชุดนี้'}</button>` : ''}</div></section></div>`;
}
async function setAi() {
  const id = S.set, s = setBy(id), R = S.rows[id], L = [...new Set($('#ailabs').value.split(',').map(x => x.trim().slice(0, 60)).filter(Boolean))]; if (L.length < 2) return toast('ใส่ label อย่างน้อย 2 แบบ'); const todo = R.map((r, i) => i).filter(i => !R[i][1]).slice(0, 400), ex = R.filter(r => r[1] && r[2]).slice(0, 20); S.labOn = true; render(); let n = 0;
  try { for (let o = 0; o < todo.length; o += 40) { const b = todo.slice(o, o + 40), rows = b.map(i => R[i]), r = (await askAi('label', { labels: L, texts: rows.map(x => x[0]), examples: ex.map(x => [x[0], x[1]]) })).items; for (const x of Array.isArray(r) ? r : []) { const row = rows[Number(x?.i)]; if (row && !row[1] && L.includes(x.l)) { row[1] = x.l; row[2] = 0; n++; } } } toast(`ใส่ให้ ${n} แถว ตรวจแล้วกดยืนยัน`); if (n) S.setF = '?'; }
  catch (e) { toast(aiErr(e)); } finally { S.labOn = false; S.q8 = null; if (n && S.sets.includes(s)) saveSet(s, true); if (S.view === 'library') render(); }
}

/* ---------- Public / Private: ค่าเริ่มต้นเป็นส่วนตัว เปิดเผยหลังเห็นรายการที่จะแบ่งปัน ---------- */
const isPub = id => mineShared().some(x => x.a.id === id), pubSet = id => S.pubSets.find(p => p.mine && p.id === id);
const visUi = (act, id, on, stale) => `<div class="vis"><div class="seg2" role="group" aria-label="การเปิดเผย"><button data-a="${act}" data-v="1|${id}" aria-pressed="${on}">Public</button><button data-a="${act}" data-v="0|${id}" aria-pressed="${!on}">Keep it private</button></div>${stale ? `<button class="link" data-a="${act}" data-v="1|${id}">อัปเดตตัวที่ Public</button>` : ''}</div>`;
const vis = a => { const p = mineShared().find(x => x.a.id === a.id); return visUi('vis', a.id, !!p, p && a.at > p.a.at + 5000); }, visSet = s => { const p = pubSet(s.id); return visUi('visS', s.id, !!p, p && s.at > p.at + 5000); };
function askPub(title, body, act, id) { const d = $('#keyDlg'); d.classList.remove('hop'); d.innerHTML = `<h2>${title}</h2>${body}<div class="row"><button class="go" data-a="${act}" data-v="${id}">ทำเป็น Public</button><button data-a="keyDone">Keep it private</button></div>`; if (!d.open) d.showModal(); }
async function pubSetNow(s) { try { if (setT[s.id]) await saveSet(s, true); else await chain['s' + s.id]; await api('PUT', `sets/${s.id}/public`); await subLib(); return true; } catch (e) { toast(aiErr(e)); } }
async function unpubSet(id) { try { await api('DELETE', `sets/${id}/public`); await subLib(); return true; } catch (e) { toast(aiErr(e)); } }

/* ---------- Collection: ที่เก็บ agent และ dashboard ---------- */
const DIM = ['ครีเอทีฟ', 'วิเคราะห์', 'สื่อสาร', 'ลงมือทำ', 'ความเร็ว', 'ละเอียด'];
function power(a) { // ศักยภาพจากฟังก์ชันและนิสัย · ตอนนี้ = ศักยภาพ × ความรู้/100 (สูตรเดียวกับ HOOSE Ecosystem)
  const h = k => a.skills.includes(k), [, talk, care, play] = a.axes, cl = v => Math.round(Math.max(20, Math.min(98, v))), ks = S.know[a.id] || [], ss = setsOf(a);
  const pot = [35 + h('idea') * 30 + h('draft') * 15 + play * .15, 35 + h('extract') * 20 + h('check') * 20 + h('summary') * 10 + h('watch') * 10, 35 + h('chat') * 20 + h('greet') * 10 + h('draft') * 15 + talk * .15, 25 + a.skills.filter(k => MODSK.includes(k)).length * 7 + h('draft') * 15 + h('extract') * 10 + a.policy.run * 10, 55 + (100 - talk) * .2 - care * .1 + h('summary') * 10, 35 + h('check') * 25 + care * .2 + a.strict * 10 + h('report') * 10].map(cl);
  const pieces = files(ks).length + ss.length, lines = ks.reduce((s, k) => s + k.text.split('\n').length, 0) + ss.reduce((s, id) => s + S.rows[id].length, 0), teach = a.role.trim() ? 10 + Math.min(10, a.role.length / 60) : 0, know = Math.round(Math.min(60, pieces * 12) + Math.min(20, Math.log10(lines + 1) * 5) + teach);
  return { pot, know, now: pot.map(v => Math.round(v * know / 100)), pieces };
}
function radar(p) {
  const C = 150, Y = 128, R = 92, pt = (i, v) => { const t = -Math.PI / 2 + i * Math.PI / 3; return [C + Math.cos(t) * R * v / 100, Y + Math.sin(t) * R * v / 100].map(n => n.toFixed(1)); }, poly = v => v.map((x, i) => pt(i, x).join()).join(' ');
  return `<figure class="radar"><svg viewBox="0 0 300 256" role="img" aria-label="พลัง 6 ด้าน ${DIM.map((d, i) => `${d} ตอนนี้ ${p.now[i]} ศักยภาพ ${p.pot[i]}`).join(', ')}">${[50, 100].map(v => `<polygon class="g" points="${poly(Array(6).fill(v))}"/>`).join('')}${DIM.map((_, i) => { const [x, y] = pt(i, 100); return `<line class="g" x1="${C}" y1="${Y}" x2="${x}" y2="${y}"/>`; }).join('')}<polygon class="pot" points="${poly(p.pot)}"/><polygon class="now" points="${poly(p.now)}"/>${p.now.map((v, i) => { const [x, y] = pt(i, v); return `<circle cx="${x}" cy="${y}" r="4"><title>${DIM[i]}: ตอนนี้ ${v} จากศักยภาพ ${p.pot[i]}</title></circle>`; }).join('')}${DIM.map((d, i) => { const [x, y] = pt(i, 116); return `<text x="${x}" y="${+y + 4}" text-anchor="${Math.abs(x - C) < 5 ? 'middle' : x > C ? 'start' : 'end'}">${d}</text>`; }).join('')}</svg><figcaption><span class="k1">ตอนนี้</span><span class="k2">ศักยภาพเมื่อสอนเต็มที่</span></figcaption></figure>`;
}
const refsOf = a => { const out = [], u = new Set(); (S.know[a.id] || []).forEach(k => { for (const m of k.text.matchAll(/ที่มา: (.*?) (https:\/\/[^\s"<>]+)/g)) if (!u.has(m[2])) { u.add(m[2]); out.push({ n: m[1] || m[2], u: m[2] }); } }); files(S.know[a.id] || []).filter(f => !f.name.startsWith('แหล่งจากเว็บ')).forEach(f => out.push({ n: f.name })); setsOf(a).forEach(id => out.push({ n: 'Library: ' + setBy(id).name })); return out; };
const day = t => new Date(t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
const placesOf = a => { const m = new Map(); a.keys.forEach(k => k.places.forEach(x => { const o = m.get(x.p) || { p: x.p, n: 0, at: 0, on: false }; o.n += x.n; o.at = Math.max(o.at, x.at); o.on ||= live(k); m.set(x.p, o); })); return [...m.values()].sort((x, y) => y.on - x.on || y.at - x.at); };
const stat = a => `<span class="st ${a.active ? 'on' : ''}">Lv ${a.level} · ${a.active ? 'Active' : 'Inactive'}</span>`;
function collection(M) {
  const L = S.agents, a = L.find(x => x.id === S.col) || L[0]; S.col = a?.id; const n = Math.max(18, Math.ceil((L.length + 6) / 3) * 3) - L.length;
  M.innerHTML = `<div class="sbx"><section class="stack"><div class="row"><h1>Collection</h1><span class="mut">${L.length}</span></div><div class="who">${L.map(x => { const u = placesOf(x).filter(p => p.on).map(p => p.p); return `<button class="slot pick ${x.id === S.col ? 'cur' : ''}" data-a="col" data-v="${x.id}" aria-pressed="${x.id === S.col}">${pic(x)}<span class="t">${esc(x.name)}</span>${stat(x)}${u.length ? `<span class="mut us">${esc(u.slice(0, 2).join(', '))}${u.length > 2 ? ` +${u.length - 2}` : ''}</span>` : ''}</button>`; }).join('')}${Array.from({ length: n }, (_, i) => `<button class="slot none" data-a="newA" aria-label="สร้าง agent ใหม่" ${i ? 'tabindex="-1"' : ''}><i></i></button>`).join('')}</div></section><section class="dash" id="dash"></section></div>`; paint(M); dash();
}
function dash() {
  const D = $('#dash'), a = S.agents.find(x => x.id === S.col); if (!D) return; if (!a) { D.innerHTML = '<h1>ยังไม่มี agent</h1><div><button class="go" data-a="view" data-v="labs">ไปที่ Labs</button></div>'; return; }
  if (!S.know[a.id]) { D.innerHTML = '<p class="mut">กำลังโหลด…</p>'; know(a.id).then(() => S.view === 'collection' && S.col === a.id && dash()).catch(e => { D.innerHTML = `<div><p class="warn">${esc(aiErr(e))}</p><button data-a="col" data-v="${a.id}">ลองใหม่</button></div>`; }); return; }
  const p = power(a), r = a.train.runs[0], B = a.brief, refs = refsOf(a), hist = [...a.train.runs].reverse(), use = placesOf(a), copies = count('copy', a.id);
  D.innerHTML = `<div class="look">${pic(a)}<div class="grow"><h1>${esc(a.name)}</h1><p class="mut">${KINDS[a.kind][0]} · ${esc(a.group)}</p></div></div>
  <div class="row"><div class="vis" role="group" aria-label="สถานะ"><button data-a="active" data-v="1|${a.id}" aria-pressed="${a.active}">Active</button><button data-a="active" data-v="0|${a.id}" aria-pressed="${!a.active}">Inactive</button></div>${vis(a)}</div>
  <div class="pw">${radar(p)}<dl class="nums"><div><dt>Level</dt><dd>${a.level}<small> อีก ${a.next} XP</small></dd></div><div><dt>ความรู้</dt><dd>${p.know}<small>/100</small></dd></div><div><dt>คะแนนสอบ</dt><dd>${r ? Number(r.after) + '<small>/100</small>' : '–'}</dd></div></dl></div>
  <div><h2>ใช้อยู่ที่</h2>${use.map(x => `<div class="file"><span>${esc(x.p)}<small>${x.n ? `${x.n.toLocaleString()} ครั้ง · ล่าสุด ${day(x.at)}` : 'เชื่อมแล้ว ยังไม่ถูกเรียก'}${x.on ? '' : ' · key ใช้ไม่ได้แล้ว'}</small></span></div>`).join('')}${copies ? `<div class="file"><span>Community<small>ถูกหยิบไปใช้ ${copies} ครั้ง</small></span></div>` : ''}${use.length || copies ? '' : '<p class="mut">ยังไม่ถูกใช้ที่ไหน</p>'}<div><button data-a="keysOf" data-v="${a.id}">เชื่อมด้วย API Key</button></div></div>
  <div><h2>สรรพคุณ</h2><p>${esc(B?.sum || a.role)}</p>${B?.good.length ? `<ul>${B.good.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>
  <div><h2>ความสามารถ</h2><div class="chips">${a.skills.map(k => `<span>${SKILLS[k][0]}</span>`).join('')}${a.codes.map(c => `<span>${esc(c.name)}</span>`).join('')}</div></div>
  <div><h2>เหมาะกับโปรเจกต์</h2>${B?.fit.length ? B.fit.map(x => `<div class="file"><span>${esc(x.p)}<small>${esc(x.why)}</small></span></div>`).join('') + (B.not.length ? `<p class="mut">ไม่เหมาะกับ ${B.not.map(esc).join(', ')}</p>` : '') : ''}<div><button data-a="brief" ${S.sample && !S.brOn ? '' : 'disabled'}>${S.brOn ? 'กำลังวิเคราะห์…' : B ? 'วิเคราะห์ใหม่' : 'ให้ AI วิเคราะห์'}</button></div></div>
  ${refs.length ? `<div><h2>แหล่งอ้างอิง</h2><ul>${refs.slice(0, 12).map(x => `<li>${x.u ? `<a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.n)}</a>` : esc(x.n)}</li>`).join('')}</ul>${refs.length > 12 ? `<p class="mut">และอีก ${refs.length - 12}</p>` : ''}</div>` : ''}
  ${hist.length > 1 ? `<div><h2>ประวัติการเทรน</h2><div class="hbars">${hist.map((x, i) => `<div><span>ครั้งที่ ${i + 1}</span><i style="width:${Math.min(100, Number(x.after) || 0)}%"></i><b>${Number(x.after) || 0}</b></div>`).join('')}</div></div>` : ''}
  <div class="row"><button class="go" data-a="openIn" data-v="${a.id}">เทรนต่อใน Labs</button><button data-a="dup" data-v="${a.id}">ทำสำเนา</button><button class="bad" data-a="del" data-v="${a.id}">${S.del === a.id ? 'ยืนยันลบ' : 'ลบ'}</button></div>`; paint(D);
}
async function brief() {
  const a = S.agents.find(x => x.id === S.col); S.brOn = true; dash();
  try { await flush(a); a.brief = (await askAi('brief', { agent: a.id })).brief; S.brOn = false; if (S.view === 'collection' && S.col === a.id) { dash(); party($('#dash .look')); } }
  catch (e) { toast(aiErr(e)); } finally { S.brOn = false; if (S.view === 'collection') dash(); }
}

/* ---------- อ่านไฟล์ใหญ่ทีละส่วนในเครื่อง ---------- */
const script = src => new Promise((ok, no) => { if ($(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(Error('โหลดตัวอ่านไฟล์ไม่สำเร็จ')); }; document.head.append(s); });
async function* pieces(f, R) { // ส่งข้อความออกมาทีละก้อน ไม่โหลดทั้งไฟล์เข้าหน่วยความจำ
  const x = f.name.split('.').pop().toLowerCase();
  if (x === 'pdf') {
    const u = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/'; await script(u + 'pdf.min.js'); pdfjsLib.GlobalWorkerOptions.workerSrc = u + 'pdf.worker.min.js';
    const T = new pdfjsLib.PDFDataRangeTransport(f.size, null); T.requestDataRange = (a, b) => f.slice(a, b).arrayBuffer().then(d => T.onDataRange(a, new Uint8Array(d)));
    const d = await pdfjsLib.getDocument({ range: T, disableAutoFetch: true, disableStream: true }).promise;
    try { for (let i = 1; i <= d.numPages; i++) { const p = await d.getPage(i); yield (await p.getTextContent()).items.map(z => z.str + (z.hasEOL ? '\n' : '')).join('') + '\n'; p.cleanup(); R.at(i / d.numPages); } } finally { d.destroy(); } return;
  }
  if (x === 'docx') { if (f.size > 200e6) throw Error('ไฟล์ Word อ่านได้ไม่เกิน 200 MB'); await script('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js'); yield (await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() })).value; return; }
  if (!['txt', 'md', 'csv', 'json', 'srt'].includes(x)) throw Error(`ยังอ่านไฟล์ .${x} ไม่ได้`);
  let enc = 'utf-8'; try { new TextDecoder('utf-8', { fatal: true }).decode(await f.slice(0, 65536).arrayBuffer(), { stream: true }); } catch { enc = 'windows-874'; } // ไฟล์ไทยรุ่นเก่า
  const dec = new TextDecoder(enc), step = 4 * 1048576; let tail = '';
  for (let o = 0; o < f.size; o += step) { const t = tail + dec.decode(await f.slice(o, o + step).arrayBuffer(), { stream: true }), c = t.lastIndexOf('\n'); if (c < 0 && t.length < 1e6) { tail = t; } else { yield c < 0 ? t : t.slice(0, c + 1); tail = c < 0 ? '' : t.slice(c + 1); } R.at((o + step) / f.size); }
  yield tail + dec.decode();
}
async function addKnow(name, src, bytes, R) {
  const a = cur(), ks = await know(a.id), room = PARTS - ks.length; if (room < 1) throw Error('ข้อมูลเต็มแล้ว ลบไฟล์เก่าก่อน'); if (used(a.id) + bytes > GB3) throw Error('รวมแล้วเกิน 3 GB');
  const cap = Math.min(room, 10) * 58000, hit = {}; let keep = [], len = 0, full = 0, every = 1, n = 0;
  for await (const p of src) { // ไฟล์ยาวเกินเพดาน: เก็บตัวอย่างกระจายเท่า ๆ กันทั้งไฟล์
    if (R?.stop) throw Error('หยุดอ่านแล้ว'); const c = clean(p); for (const h in c.hit) hit[h] = (hit[h] || 0) + c.hit[h]; full += c.text.length;
    for (const { text } of chunk({ name, text: c.text })) { if (n++ % every) continue; keep.push(text); len += text.length + 1; if (len > cap) { keep = keep.filter((_, i) => i % 2 === 0); every *= 2; len = keep.reduce((s, x) => s + x.length + 1, 0); } }
  }
  const text = keep.join('\n'); if (text.length < 10) throw Error('ไม่พบข้อความ (ไฟล์สแกนอ่านไม่ได้)'); const parts = Math.ceil(text.length / 60000), file = newId();
  for (let i = 0; i < parts; i++) { const s = { id: newId() + i, aid: a.id, file, name: name.slice(0, 100) + (parts > 1 ? ` (${i + 1}/${parts})` : ''), text: text.slice(i * 60000, (i + 1) * 60000), hit: i ? {} : hit, size: i ? 0 : bytes, full: i ? 0 : full }; if (i) s.full = 0; else s.full = full; if (!a.draft) await postKnow(s); ks.push(s); }
}
const postKnow = k => api('POST', `agents/${k.aid}/knowledge`, k);
async function addFiles(fs) {
  if (S.reading) return toast('รอไฟล์ก่อนหน้าให้เสร็จก่อน'); const a = cur(), err = [];
  for (const f of fs) { const R = S.reading = { name: f.name, pct: 0, at(v) { this.pct = Math.min(99, Math.round(v * 100)); const p = $('#pct'); if (p) p.textContent = this.pct + '%'; } }; if (cur() !== a) break; sec('files'); try { await addKnow(f.name, pieces(f, R), f.size, R); } catch (e) { console.warn(e); err.push(`${f.name}: ${/[ก-๙]/.test(e.message) ? e.message : 'อ่านไฟล์ไม่ได้'}`); if (R.stop) break; } }
  S.reading = null; if (cur() === a) { sec('files'); if (a.draft) left(); else { sec('train'); play('ok'); } } toast(err.length ? err.join(' · ') : 'เพิ่มข้อมูลแล้ว'); if (!err.length && S.view === 'labs' && cur() === a) party($('#drop'));
}
async function dl(filename, data) { try { const u = URL.createObjectURL(new Blob([data])), l = document.createElement('a'); l.href = u; l.download = filename; l.click(); setTimeout(() => URL.revokeObjectURL(u), 3e4); toast('บันทึก ' + filename + ' แล้ว'); play('ok'); const b = $('[data-a=zip],[data-a=boxDl],[data-a=acExport]'); if (b) party(b); } catch { toast('ดาวน์โหลดไม่สำเร็จ ลองใหม่อีกครั้ง'); } }
function bundle(a) {
  const f = Object.values(FILES(a)).map(([n, g]) => [n, g()]); if (a.kind === 'mod') f.push(['demo.html', demoHtml(a)]);
  a.codes.forEach(c => f.push([`code/${c.name}.js`, `// ${c.side} · ${c.about.replace(/\n/g, ' ')}\n${c.code}\n`]));
  if (!S.noK) { const c = chunks(a.id); if (c.length) f.push(['knowledge.json', JSON.stringify({ agent: a.name, chunks: c }, null, 1)]); const d = jsonl(a); if (d) f.push(['dataset.jsonl', d]); }
  return zip(f);
}
/* เพิ่ม agent ลง Collection แล้วให้ตัวละครขึ้นรูปทีละแถว */
async function add(a) { // สร้างในฐานข้อมูลให้สำเร็จก่อน แล้วค่อยแสดงว่าสร้างแล้ว
  const ks = (S.know[a.id] || []).map(k => ({ ...k, aid: a.id })), was = a.draft; delete a.draft; Object.assign(a, { active: true, uses: 0, level: 1, next: 30, codes: [] }); try { a.ver = (await api('PUT', 'agents/' + a.id, { agent: wire(a), ver: 0 })).ver; } catch (e) { if (was) a.draft = true; toast(aiErr(e)); return false; }
  S.agents.unshift(a); S.know[a.id] = []; let bad = 0; for (const k of ks) try { await postKnow(k); S.know[a.id].push(k); } catch (e) { bad++; console.warn(e); } if (bad) toast(`สร้างแล้ว แต่ข้อมูล ${bad} ส่วนยังไม่ถูกบันทึก เพิ่มใหม่ในขั้นที่ 2`);
  S.cur = a.id; S.view = 'labs'; S.item = null; render(); const L = $('#left'); L.classList.add('born'); setTimeout(() => L.classList.remove('born'), 1300); scrollTo({ top: 0 }); return true;
}

/* ---------- ตั้งค่าบัญชี ---------- */
const LOGO = { body: '#39ff14', suit: '#17171a', trim: '#ffffff', hat: 'cap', outfit: 'plain', tool: 'none', extra: 'none' };
const IDLE = { 15: '15 นาที', 30: '30 นาที', 60: '1 ชั่วโมง', 0: 'ไม่ออกเอง' };
const meLook = () => ({ ...BLANK.look, ...S.profile?.look });
function who() { const w = $('#who'); w.dataset.a = S.guest ? 'signIn' : 'view'; if (S.guest) { w.innerHTML = '<span class="in">เข้าสู่ระบบ</span>'; w.setAttribute('aria-label', 'เข้าสู่ระบบ'); return; } w.setAttribute('aria-label', 'ตั้งค่าบัญชี'); w.innerHTML = `${face('smile', meLook())}<span>${esc(S.profile.handle)}</span>`; paint(w); w.setAttribute('aria-current', S.view === 'account'); }
function account(M) {
  const p = S.profile, L = meLook(), keys = S.agents.flatMap(a => a.keys.map(k => ({ a, k }))), D = S.accDel;
  const block = (t, d, h) => `<section class="acc"><div><h2>${t}</h2>${d ? `<p class="mut">${d}</p>` : ''}</div><div class="body">${h}</div></section>`;
  M.innerHTML = `<div class="acctop"><div class="look">${face('smile', L)}<div><h1>${esc(p.handle)}</h1><p class="mut">${esc(p.email)}</p></div></div><button data-a="logout">ออกจากระบบ</button></div>
  ${block('โปรไฟล์', '', `<form id="fProfile" class="stack"><label class="f" for="acName">ชื่อที่แสดง<input id="acName" maxlength="30" required value="${esc(p.handle)}"></label><h3>รูปโปรไฟล์</h3><div class="sw">${COLORS.map(c => `<button type="button" data-a="acLook" data-k="body" data-v="${c}" aria-pressed="${c === L.body}" aria-label="สี ${c}" style="--c:${c}"></button>`).join('')}</div><div class="opts">${Object.entries(HATS).map(([k, n]) => `<button type="button" data-a="acLook" data-k="hat" data-v="${k}" aria-pressed="${k === L.hat}">${n}</button>`).join('')}</div><div><button class="go">บันทึกชื่อ</button></div></form>`)}
  ${block('ความปลอดภัย', 'ออกจากระบบเองเมื่อไม่ได้ใช้งาน', `<div class="opts">${Object.entries(IDLE).map(([k, n]) => `<button data-a="acIdle" data-v="${k}" aria-pressed="${+k === (p.idle ?? 30)}">${n}</button>`).join('')}</div>`)}
  ${block('API Keys', '', keys.map(({ a, k }) => `<div class="file"><span>${esc(a.name)} · ${esc(k.name)} <span class="mut">••••${esc(k.last4)}</span><small>${live(k) ? k.scopes.length + ' สิทธิ์ · ใช้งานได้' : k.off ? 'ยกเลิกแล้ว' : 'หมดอายุแล้ว'}</small></span>${live(k) ? `<button class="link" data-a="acKey" data-v="${a.id}|${esc(k.id)}">ยกเลิก</button>` : ''}</div>`).join('') || '<p class="mut">ยังไม่มี key</p>')}
  ${block('การแสดงผล', '', `<div class="opts"><button data-a="bg" data-v="white" aria-pressed="${document.body.dataset.bg === 'white'}">ขาว</button><button data-a="bg" data-v="black" aria-pressed="${document.body.dataset.bg === 'black'}">ดำ</button></div>`)}
  ${block('ข้อมูลของคุณ', `${S.agents.length} agent ในบัญชี`, `<div><button data-a="acExport">ดาวน์โหลดข้อมูลทั้งหมด</button></div>${D ? `<form id="fDel" class="stack"><p>จะลบ agent ข้อมูลที่ใส่ ชุดข้อมูล key และตัวที่แบ่งปันใน Community ทั้งหมด กู้คืนไม่ได้ บัญชียังอยู่</p><label class="f" for="acDel">พิมพ์ ลบข้อมูล เพื่อยืนยัน<input id="acDel" autocomplete="off" required></label><div class="row"><button class="bad">ลบถาวร</button><button type="button" data-a="acDelNo">ยกเลิก</button></div></form>` : '<div><button class="bad" data-a="acDelAsk">ลบข้อมูล GHOLA ทั้งหมด</button></div>'}`)}`; paint(M);
}
async function setProfile(d) { try { S.profile = { ...S.profile, ...(await api('PUT', 'profile', d)).me }; who(); return true; } catch (e) { toast(aiErr(e)); } }
async function accSubmit(f) {
  const b = $('.go,.bad', f); b.disabled = true;
  try {
    if (f.id === 'fProfile') { const n = $('#acName').value.trim(); if (n && await setProfile({ handle: n })) { subLib(); toast('บันทึกแล้ว'); account($('#main')); } }
    if (f.id === 'fDel') {
      if ($('#acDel').value.trim() !== 'ลบข้อมูล') return toast('พิมพ์คำว่า ลบข้อมูล ให้ตรง'); S.train?.ctl.abort(); Object.values(pend).forEach(clearTimeout); Object.keys(pend).forEach(k => delete pend[k]); failed.clear();
      try { await api('DELETE', 'profile', { confirm: 'ลบข้อมูล' }); } catch (e) { return toast(aiErr(e)); }
      Object.assign(S, { accDel: false, view: 'labs', cur: null, draft: null, set: null, col: null, talk: {}, undo: null, idea: '' }); S.draft = fresh(); S.know = { [S.draft.id]: [] }; await reload(); subLib(); toast('ลบข้อมูล GHOLA แล้ว');
    }
  } finally { b.disabled = false; }
}
async function accExport() { const k = []; for (const a of S.agents) k.push(...await know(a.id)); const p = { handle: S.profile.handle, email: S.profile.email, look: S.profile.look }; dl('my-data.json', JSON.stringify({ profile: p, agents: S.agents, knowledge: k, datasets: await Promise.all(S.sets.map(async x => ({ ...x, rows: await rowsOf(x.id) }))) }, null, 1)); }

/* ---------- ปุ่ม ---------- */
const A = {
  bg: setBg, logout, signIn: () => signIn(), inUp: v => signIn('', !!v), inNo: () => $('#inDlg').close(), retry: async () => { const l = [...failed]; for (const [k, x] of l) await push(k, x.fn); if (!failed.size) toast('บันทึกครบแล้ว'); }, libRetry: () => { S.libOn = false; S.libErr = ''; render(); subLib(); }, kRetry: () => { S.kErr = null; render(); },
  view: v => { S.view = v; S.item = null; S.del = null; render(); scrollTo(0, 0); }, item: v => { S.item = v; render(); scrollTo(0, 0); }, back: () => { S.item = null; render(); }, cat: v => { S.cat = v; render(); },
  like: async () => { const on = !S.lib.find(i => i.key === S.item)?.liked; if (await mark('like', S.item, on) && on) party($('#like')); },
  fork: async (v, b) => { const x = items().find(i => i.key === v), labs = x.uid === 'ghola'; b.disabled = true; const c = norm({ ...JSON.parse(JSON.stringify(x.a)), id: newId(), from: labs ? null : { by: x.by, name: x.a.name }, policy: { view: true, read: false, edit: false, drop: false, run: false } }, AG); if (!await add(c)) { b.disabled = false; return; } mark('copy', v, true); toast('อยู่ใน Collection แล้ว เปิดเพิ่มได้ที่สิทธิ์'); },
  openIn: v => { S.cur = v; S.undo = null; S.view = 'labs'; render(); scrollTo(0, 0); },
  new: () => { S.cur = null; S.undo = null; render(); scrollTo(0, 0); $('#idea').focus({ preventScroll: true }); }, make: async () => { const a = S.draft; if (!a.name.trim() || !a.role.trim() || S.making) return; S.making = true; ['#make', '#makeT'].forEach(q => $(q) && ($(q).disabled = true)); try { if (!await add(a)) { ready2(); return; } S.draft = fresh(); S.know[S.draft.id] = []; S.undo = null; await makeKey(a, 'หลัก', { scopes: ['*'] }); return true; } finally { S.making = false; } },
  tpl: v => { const a = cur(), t = JSON.parse(JSON.stringify(starters().find(x => x.key === v).a)); snap(a); apply(a, t); right(); left(); }, aiAll, aiRole, undo: () => { const a = cur(); Object.assign(a, S.undo.v); S.undo = null; right(); touch(true); },
  edit: v => { if (v === S.cur) return; S.cur = v; S.undo = null; render(); scrollTo(0, 0); }, dup: async v => { const a = S.agents.find(x => x.id === v), c = norm({ ...JSON.parse(JSON.stringify(a)), id: newId(), name: a.name.slice(0, 34) + ' สำเนา', keys: [] }, AG), src = await know(v), m = {}; S.know[c.id] = src.map((k, i) => ({ ...k, id: newId() + i, file: m[k.file] ||= newId(), aid: c.id })); if (!await add(c)) return; try { for (const x of a.codes) c.codes = (await api('POST', `agents/${c.id}/codes`, x)).codes; toast('ทำสำเนาแล้ว'); } catch (e) { toast('ทำสำเนาแล้ว แต่โค้ดยังไม่ครบ: ' + aiErr(e)); } },
  del: async v => { if (S.del !== v) { S.del = v; return shelf(); } S.del = null; const pub = isPub(v); if (S.train?.id === v && S.train.on) S.train.ctl.abort(); clearTimeout(pend[v]); delete pend[v]; await chain['a' + v]; try { await api('DELETE', 'agents/' + v); } catch (e) { return toast(aiErr(e)); } failed.delete('a' + v); note(); S.agents = S.agents.filter(a => a.id !== v); delete S.know[v]; if (pub) subLib(); if (S.cur === v) S.cur = null; render(); toast('ลบแล้ว'); },
  pickImport: () => $('#imp').click(), unshare: async v => { if (await unshare(v)) { toast('เป็นส่วนตัวแล้ว'); S.item = null; render(); } },
  vis: async v => { const [on, id] = v.split('|'), a = S.agents.find(x => x.id === id); if (on === '0') { if (isPub(id) && await unshare(id)) toast('เป็นส่วนตัวแล้ว'); return; }
    askPub(`ทำ ${esc(a.name)} เป็น Public`, `<label class="f" for="desc">คำอธิบาย<textarea id="desc" class="sm" maxlength="600">${esc(a.desc || a.brief?.sum || a.role)}</textarea></label><p>ทุกคนที่มีบัญชีจะเห็นชื่อ “${esc(S.profile.handle)}” หน้าตา พฤติกรรม หน้าที่ ข้อห้าม และฟังก์ชัน ใครก็หยิบไปแก้และใช้ต่อได้</p><p class="mut">ไม่ส่งไฟล์ข้อมูล ชุดใน Library ข้อสอบ วิธีคิด และ API Key</p>${tick('id="withL"', false, 'แนบบทเรียนจากการเทรน', 'อาจมีรายละเอียดจากไฟล์ของคุณปนอยู่')}`, 'pubA', id); },
  pubA: async (v, b) => { b.disabled = true; const a = S.agents.find(x => x.id === v), l = $('#withL').checked, t = $('#desc').value; a.desc = t; let ok = false; try { if (await save(a, true) !== false) { await api('PUT', `agents/${v}/public`, { desc: t, lessons: l }); await subLib(); ok = true; } } catch (e) { toast(aiErr(e)); } if (ok) { A.keyDone(); toast('อยู่ใน Community แล้ว 🎉'); party(); play('ok'); } else b.disabled = false; },
  visS: async v => { const [on, id] = v.split('|'), s = setBy(id); if (on === '0') { if (pubSet(id) && await unpubSet(id)) toast('เป็นส่วนตัวแล้ว'); return; } const n = (await rowsOf(id)).filter(r => r[1] && r[2]).length; askPub(`ทำ ${esc(s.name)} เป็น Public`, `<p>ทุกคนที่มีบัญชีจะอ่านและคัดลอกข้อความกับ label ทั้ง ${n.toLocaleString()} แถวที่ตรวจแล้วได้ พร้อมชื่อ “${esc(S.profile.handle)}”</p><p class="warn">ตรวจก่อนว่าไม่มีข้อมูลลูกค้าหรือความลับ ระบบปิดอีเมล เบอร์ และ key ให้แล้ว แต่ไม่รู้จักชื่อคนหรือชื่อบริษัท</p>`, 'pubS', id); },
  pubS: async (v, b) => { b.disabled = true; if (await pubSetNow(setBy(v))) { A.keyDone(); toast('อยู่ใน Library สาธารณะแล้ว 🎉'); party(); } else b.disabled = false; },
  col: v => { S.col = v; S.del = null; render(); pop($(`[data-a=col][data-v="${v}"]`)); if (innerWidth < 861) $('#dash').scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }); }, brief: () => brief(), makeT: async () => { if (await A.make() && S.sample) train(); },
  useSet: async v => { const a = cur(); a.sets = a.sets.includes(v) ? a.sets.filter(x => x !== v) : a.sets.length < 6 ? [...a.sets, v] : (toast('ใช้ได้สูงสุด 6 ชุดต่อ agent'), a.sets); await rowsOf(v).catch(() => toast('โหลดชุดข้อมูลไม่สำเร็จ')); save(a); sec('files'); sec('train'); ready2(); pop($(`[data-a=useSet][data-v="${v}"]`)); },
  setOpen: v => { S.set = v; S.setP = 0; S.setF = ''; render(); scrollTo(0, 0); }, setBack: () => { S.set = null; S.delS = null; render(); }, setPg: v => { S.setP = +v; render(); }, setFile: () => $('#setf').click(), setAi: () => setAi(),
    setFork: async () => { const s = setBy(S.set); try { await newSet(s.name, s.desc, (await rowsOf(S.set)).map(r => [r[0], r[1]]), { by: s.by, name: s.name }); } catch (e) { toast(e.message); } }, setOk: () => { S.rows[S.set].forEach(r => { if (r[1]) r[2] = 1; }); S.setF = ''; saveSet(setBy(S.set), true); render(); party($('.dhead')); toast('ยืนยันแล้ว ใช้เทรนได้'); },
  rowDel: v => { S.rows[S.set].splice(+v, 1); S.q8 = null; saveSet(setBy(S.set)); render(); }, setCheck: () => { S.q8 = { id: S.set, r: quality(S.rows[S.set]) }; render(); },
  setUse: v => { const a = S.agents.find(x => x.id === v), i = S.set; a.sets = a.sets.includes(i) ? a.sets.filter(x => x !== i) : a.sets.length < 6 ? [...a.sets, i] : (toast('ใช้ได้สูงสุด 6 ชุดต่อ agent'), a.sets); save(a, true); render(); },
  setDl: v => { const s = setBy(S.set), q = x => `"${String(/^[=+\-@]/.test(x) ? "'" + x : x).replace(/"/g, '""')}"`, R = S.rows[S.set]; dl(slug({ name: s.name }).replace(/^agent$/, 'dataset') + (v === 'csv' ? '.csv' : '.txt'), v === 'csv' ? '\ufefftext,label\n' + R.map(r => q(r[0]) + ',' + q(r[1])).join('\n') : R.map(r => JSON.stringify({ text: r[0], label: r[1] })).join('\n')); },
  setDel: async () => { const s = setBy(S.set); if (S.delS !== s.id) { S.delS = s.id; return render(); } const pub = !!pubSet(s.id); clearTimeout(setT[s.id]); delete setT[s.id]; await chain['s' + s.id]; try { await api('DELETE', 'sets/' + s.id); } catch (e) { return toast(aiErr(e)); } failed.delete('s' + s.id); note(); S.sets = S.sets.filter(x => x !== s); delete S.rows[s.id]; S.agents.forEach(a => { a.sets = a.sets.filter(x => x !== s.id); }); if (pub) subLib(); S.set = S.delS = null; render(); toast('ลบแล้ว'); },
  act, rand: () => { const r = o => { const k = Object.keys(o); return k[Math.floor(Math.random() * k.length)]; }, c = [...COLORS].sort(() => Math.random() - .5); cur().look = { body: c[0], suit: c[1], trim: c[2], hat: r(HATS), outfit: r(OUTFITS), tool: r(TOOLS) }; touch(); sec('look'); sec('mind'); play('ok', ''); },
  set: (v, b) => { const a = cur(), k = b.dataset.k, s = k === 'depth' ? 'train' : k.startsWith('look') ? 'look' : 'mind'; if (k === 'kind') { a.kind = v; if (v === 'agent') a.skills = a.skills.filter(x => !MODSK.includes(x)); else if (!a.skills.some(x => MODSK.includes(x))) a.skills = [...a.skills, 'walk', 'greet']; if (!a.skills.length) a.skills = ['chat']; save(a); right(); left(); if (!a.draft) shelf(); return; } if (k === 'sit') S.sit = v; else if (k === 'depth') S.depth = v; else if (k.startsWith('beh.')) { a.behaviors[S.sit][k.slice(4)] = v; touch(); } else { a.look[k.slice(5)] = v; touch(); sec('mind'); } sec(s); if (s === 'mind') play(S.sit); $(`#s-${s} [data-k="${k}"][data-v="${v}"]`)?.focus({ preventScroll: true }); },
  pickFile: () => $('#file').click(), stopRead: () => S.reading && (S.reading.stop = true), addText: async () => { const t = $('#paste').value, a = cur(); if (!t.trim()) return toast('ยังไม่มีข้อความ'); try { await addKnow('ข้อความที่วาง', (async function* () { yield t; })(), new Blob([t]).size); sec('files'); if (a.draft) left(); else sec('train'); } catch (e) { toast(e.message); } },
  delKnow: async v => { const a = cur(), f = S.know[a.id].find(k => (k.file || k.id) === v); if (!a.draft) try { await api('DELETE', `agents/${a.id}/knowledge?file=${encodeURIComponent(f.file)}`); } catch (e) { return toast(aiErr(e)); } S.know[a.id] = S.know[a.id].filter(k => (k.file || k.id) !== v); sec('files'); if (a.draft) left(); else sec('train'); },
  train: () => train(cur().running), stop: () => S.train.ctl.abort(), delLesson: v => { cur().train.lessons.splice(+v, 1); touch(); sec('train'); },
  tab: v => { S.tab = v; sec('export'); }, copy: async () => { try { await navigator.clipboard.writeText($('#code').textContent); toast('คัดลอกแล้ว'); pop($('[data-a=copy]')); } catch { getSelection().selectAllChildren($('#code')); toast('เลือกโค้ดไว้ให้แล้ว กดคัดลอกจากแป้นพิมพ์'); } }, keyNew: () => { const a = cur(), name = $('#kname').value.trim() || $('#kname').placeholder, days = +$('#kexp').value; if (S.keyT === 'page') { const o = $('#korg').value.split(/[\s,]+/).filter(Boolean); if (!o.length) return toast('ใส่เว็บที่อนุญาตก่อน'); return makeKey(a, name, { origins: o, cap: +$('#kcap').value, days }); } const sc = $$('[data-sc]').filter(x => x.checked).map(x => x.dataset.sc); return makeKey(a, name, { scopes: sc.length ? sc : ['*'], days }); }, keyT: v => { S.keyT = v; sec('api'); },
  active: async v => { const [on, id] = v.split('|'), a = S.agents.find(x => x.id === id); try { a.active = (await api('PUT', `agents/${id}/active`, { on: on === '1' })).active; if (S.view === 'collection') collection($('#main')); toast(a.active ? 'เปิดใช้งานแล้ว' : 'ปิดแล้ว ทุกที่ที่เชื่อมไว้จะเรียกตัวนี้ไม่ได้'); } catch (e) { toast(aiErr(e)); } },
  newA: () => { S.cur = null; S.undo = null; S.view = 'labs'; render(); scrollTo(0, 0); $('#idea')?.focus({ preventScroll: true }); }, keysOf: v => { S.cur = v; S.undo = null; S.view = 'labs'; S.more = true; S.os.add('api'); render(); $('[data-sec=api]')?.scrollIntoView({ block: 'start' }); },
  codeSave: () => codeSave(), codeRun: (v, b) => codeRun(b), codeSide: v => { S.code.side = v; S.codeOpen = true; sec('files'); }, codeEdit: v => { const a = cur(), c = a.codes.find(x => x.id === v); S.code = { id: a.id, name: c.name, about: c.about, side: c.side, code: c.code }; S.codeOpen = true; sec('files'); $('#ccode').focus(); }, codeDel: async v => { const a = cur(); try { a.codes = (await api('DELETE', `agents/${a.id}/codes/${v}`)).codes; S.codeOpen = true; sec('files'); } catch (e) { toast(aiErr(e)); } },
  keyOff: async v => { const a = cur(); try { a.keys = (await api('DELETE', `agents/${a.id}/keys/${v}`)).keys; sec('api'); } catch (e) { toast(aiErr(e)); } }, keyCopy: async () => { try { await navigator.clipboard.writeText($('#secret').value); toast('คัดลอก key แล้ว'); party($('[data-a=keyCopy]')); } catch { $('#secret').select(); toast('เลือกไว้ให้แล้ว กดคัดลอกจากแป้นพิมพ์'); } }, keyDone: () => { $('#keyDlg').close(); $('#keyDlg').innerHTML = ''; }, apiTry: (_, b) => apiTry(b),
  findSrc: (_, b) => findSrc(b), addSrc,   acLook: async (v, b) => { const k = b.dataset.k, n = $('#acName').value; if (await setProfile({ look: { ...S.profile.look, [k]: v } })) { account($('#main')); $('#acName').value = n; $(`[data-a=acLook][data-v="${v}"]`)?.focus({ preventScroll: true }); } }, acIdle: async v => { if (await setProfile({ idle: +v })) { idleReset(); render(); } }, acKey: async v => { const [i, k] = v.split('|'), a = S.agents.find(x => x.id === i); try { a.keys = (await api('DELETE', `agents/${i}/keys/${k}`)).keys; render(); toast('ยกเลิก key แล้ว'); } catch (e) { toast(aiErr(e)); } }, acExport: accExport, acDelAsk: () => { S.accDel = true; render(); $('#acDel').focus(); }, acDelNo: () => { S.accDel = false; render(); },
  zip: () => { const a = cur(); dl(slug(a) + '.zip', bundle(a)); }, dlJson: () => { const a = cur(); dl(slug(a) + '.agent.json', agentJson(a)); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { if (b.dataset.a !== 'del' && S.del) S.del = null; if (b.dataset.a !== 'setDel') S.delS = null; A[b.dataset.a]?.(b.dataset.v, b); } });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'fIn') return signGo(e.target); if (['fProfile', 'fDel'].includes(e.target.id)) accSubmit(e.target); if (e.target.id === 'askF') { const q = $('#q').value.trim(); $('#q').value = ''; chat(q); } });
document.addEventListener('toggle', e => { if (e.target.id === 'more') S.more = e.target.open; if (e.target.id === 'trD') S.trOpen = e.target.open; if (e.target.id === 'mineD') S.mineOpen = e.target.open; if (e.target.id === 'codeD') S.codeOpen = e.target.open; const k = e.target.dataset?.sec; if (k) { e.target.open ? S.os.add(k) : S.os.delete(k); if (k === 'export' && e.target.open) sec('export'); } }, true);
document.addEventListener('input', e => {
  const t = e.target; if (t.id === 'find') { S.q = t.value; return grid(); } if (t.id === 'idea') { S.idea = t.value; return; } if (t.id === 'topic') { S.topic = t.value; return; } if (t.id === 'withK') { S.noK = !t.checked; return; } if (t.dataset.c && S.code) { S.code[t.dataset.c] = t.value; return; } if (t.id === 'cin' && S.code) { S.code.input = t.value; return; } if (!S.open || S.view !== 'labs') return; const a = cur();
  if (t.id === 'mine') { a.train.mine = t.value; save(a); return; }
  if (t.id === 'setname' || t.id === 'setdesc') return;
  if (t.id === 'strict') { a.strict = t.checked; touch(); return; } if (t.id === 'person') { a.person = t.value; touch(); sec('who'); $('#person').focus(); return; }
  if (t.dataset.f) { a[t.dataset.f] = t.value; touch(); } else if (t.dataset.ax) { a.axes[t.dataset.ax] = +t.value; touch(); } else if (t.id === 'line') { a.behaviors[S.sit].line = t.value; touch(); }
  else if (t.dataset.sk) { const k = t.dataset.sk; a.skills = Object.keys(SKILLS).filter(x => x === k ? t.checked : a.skills.includes(x)); touch(true); $('#m-job').textContent = a.skills.length + ' อย่าง'; } else if (t.dataset.po) { a.policy[t.dataset.po] = t.checked; touch(true); $('#m-pol').textContent = Object.values(a.policy).filter(Boolean).length + ' จาก 5'; }
});
document.addEventListener('change', async e => {
  const t = e.target; if (t.id === 'sort') { S.sort = t.value; grid(); } if (t.id === 'pickA') { S.cur = t.value || null; S.undo = null; render(); }
  if (t.id === 'setfil') { S.setF = t.value; S.setP = 0; render(); } if (t.dataset.row) { const x = S.rows[S.set][+t.dataset.row]; x[1] = clean(t.value).text.slice(0, 600); x[2] = x[1] ? 1 : 0; S.q8 = null; saveSet(setBy(S.set)); t.parentNode.querySelector('small')?.remove(); }
  if (t.id === 'setname' || t.id === 'setdesc') { const x = setBy(S.set); x[t.id === 'setname' ? 'name' : 'desc'] = t.value.trim() || (t.id === 'setname' ? x.name : ''); saveSet(x); }
  if (t.id === 'setf' && t.files[0]) { const f = t.files[0]; t.value = ''; (async () => { if (f.size > 20e6) throw Error('ไฟล์ใหญ่เกิน 20 MB'); let raw; try { raw = parseSet(f.name, await f.text()); } catch { throw Error('อ่านไฟล์นี้ไม่ได้ ตรวจรูปแบบ CSV หรือ JSON'); } await newSet(f.name.replace(/\.[^.]+$/, ''), '', raw); })().catch(e => toast(e.message)); } if (t.id === 'file') { addFiles([...t.files]); t.value = ''; } if (t.id === 'line') play(S.sit);
  if (t.id === 'imp' && t.files[0]) { try { const j = JSON.parse(await t.files[0].text()), src = j.agent || j; await add(norm({ ...src, keys: [], sets: [], id: newId(), role: src.role || str(j.prompt, 1500), policy: { view: true, read: false, edit: false, drop: false, run: false } }, AG)) && toast(AG.SUSPECT.test(JSON.stringify(j)) ? 'นำเข้าแล้ว แต่มีข้อความคล้ายคำสั่งหลอก AI ตรวจก่อนเปิดสิทธิ์' : 'นำเข้าแล้ว เปิดเพิ่มได้ที่สิทธิ์'); } catch { toast('ไฟล์นี้ไม่ใช่ agent.json'); } }
});
['dragover', 'dragleave', 'drop'].forEach(n => document.addEventListener(n, e => { const d = $('#drop'); if (!d) return; e.preventDefault(); d.classList.toggle('on', n === 'dragover'); if (n === 'drop' && e.dataTransfer.files.length) addFiles([...e.dataTransfer.files]); }));
addEventListener('hashchange', () => { const v = location.hash.slice(1); if (S.open && ['labs', 'collection', 'library', 'community', 'account'].includes(v) && v !== S.view) A.view(v); });

$('#keyDlg').addEventListener('cancel', e => e.preventDefault()); // กันปิดก่อนคัดลอก key
/* ---------- เริ่ม ---------- */
async function boot() {
  setBg(LS.get('bg') === 'black' ? 'black' : 'white'); $$('.logo').forEach(c => AG.tile(c.getContext('2d'), LOGO, 'smile')); const h0 = location.hash, v = h0.slice(1); if (['collection', 'library', 'community', 'account'].includes(v)) S.view = v;
  try { take(await api('GET', 'boot')); } catch (e) { if (e.code === 'signin') { S.guest = true; S.sample = S.web = true; S.sets = []; S.profile = { idle: 0 }; } else { $('#start').innerHTML = `<p class="warn" role="alert">${esc(aiErr(e))}</p><div><button class="go" id="again">ลองใหม่</button></div>`; $('#again').onclick = () => { $('#start').innerHTML = '<p class="mut">กำลังเปิด…</p>'; boot(); }; return; } }
  S.draft = fresh(); S.know[S.draft.id] = []; $('#start').hidden = true; $('#app').hidden = false; S.open = true; render(); idleReset(); subLib(); const ge = new URLSearchParams(location.search).get('err'); if (ge) { history.replaceState(null, '', '/ghola' + location.hash); if (S.guest) signIn('', false, GERR[ge] || 'เข้าด้วย Google ไม่สำเร็จ ลองใหม่'); } byLink(h0);
  const run = S.agents.find(a => a.running); if (run && S.view === 'labs') { S.cur = run.id; render(); if (S.sample) train(run.running); }
}
boot();
