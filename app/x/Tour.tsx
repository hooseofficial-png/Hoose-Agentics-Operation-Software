'use client';
// ทัวร์ครั้งแรก: ตัวชมพูพาเมาส์ไปชี้ทีละจุด ข้ามหน้าได้ · ทุกอย่างวาดทับหน้าจอ ไม่แตะข้อมูลของ Workspace
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PATHS } from '@/lib/pages';
import { resume, stepsFor, type Mark, type Spot, type Step } from '@/lib/tour';
import { component } from './runtime';
import { celebrate } from './fx';
import './tour.css';

type Box = { x: number; y: number; w: number; h: number };
type Pt = { x: number; y: number };
const KEY = 'eco-tour-', PAD = 8;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = () => innerWidth < 720;
const shown = (e: Element) => e.getClientRects().length > 0;
const inTour = (e: Element) => !!e.closest('.tr');
function spot(s: Spot): Element | null {
  if (s.css) return [...document.querySelectorAll(s.css)].find((e) => shown(e) && !inTour(e)) ?? null;
  return [...document.querySelectorAll('button')].find((e) => shown(e) && !inTour(e) && (e.textContent ?? '').trim().startsWith(s.text!)) ?? null;
}
const boxOf = (e: Element): Box => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
const low = (b: Box): Pt => ({ x: b.x + b.w * .78, y: b.y + b.h * .68 });   // ชี้มุมล่างขวา ไม่บังชื่อปุ่ม
const mid = (b: Box): Pt => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
// จอเล็กชี้เฉพาะจุดแรก จอกว้างรวมทุกจุดเป็นกรอบเดียว
function around(els: Element[]): Box | null {
  if (!els.length) return null; const all = (small() ? els.slice(0, 1) : els).map(boxOf), x = Math.min(...all.map((b) => b.x)), y = Math.min(...all.map((b) => b.y));
  return { x, y, w: Math.max(...all.map((b) => b.x + b.w)) - x, h: Math.max(...all.map((b) => b.y + b.h)) - y };
}
const same = (a: Box | null, b: Box | null) => a === b || (!!a && !!b && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) + Math.abs(a.h - b.h) < 1);

function Pink({ mood, size }: { mood: string; size: number }) { const M = component('Mascot'); return M ? <M app="pm" mood={mood} gear="" play="loop" size={size + 'px'} radius={Math.round(size * .3) + 'px'} /> : null; }

// เมาส์สีชมพู ตัวเดียวกับที่ผู้ช่วยกลางใช้ชี้ในแชต
function Pointer({ at, tap, drag }: { at: Pt; tap: unknown; drag?: ReactNode }) {
  return <div className="tr-cur" aria-hidden="true" style={{ transform: `translate(${at.x}px,${at.y}px)` }}>
    {tap ? <span key={String(tap)} className="tr-ring" /> : null}{drag && <span className="tr-drag">{drag}</span>}
    <svg width="28" height="30" viewBox="0 0 26 28"><path d="M3 2l19 9.500-8.200 2.800L10 23Z" fill="#ED2B83" stroke="#fff" strokeWidth="2" strokeLinejoin="round" /></svg>
  </div>;
}
/** จังหวะของฉากสาธิต: นับ 0..n แล้วพัก ก่อนเริ่มใหม่ · ลดการเคลื่อนไหว = เห็นภาพสุดท้ายเลย */
function useBeat(on: boolean, n: number, ms: number, hold: number) {
  const [k, setK] = useState(0);
  useEffect(() => { if (!on) return; if (calm()) { setK(n); return; } setK(0); let i = 0, t: ReturnType<typeof setTimeout>; const go = () => { i = i >= n ? 0 : i + 1; setK(i); t = setTimeout(go, i >= n ? hold : ms); }; t = setTimeout(go, ms); return () => clearTimeout(t); }, [on, n, ms, hold]);
  return k;
}

// ---------- ฉากสาธิตบนหน้าจริง
const view = (b: Box): Box => { const x = Math.max(b.x, 0), y = Math.max(b.y, 0); return { x, y, w: Math.min(b.x + b.w, innerWidth) - x, h: Math.min(b.y + b.h, innerHeight) - y }; };
const Tag = ({ b }: { b: Box }) => <span className="tr-tag" style={{ left: b.x + 12, top: Math.max(8, b.y - 13) }}>ตัวอย่าง ไม่บันทึกจริง</span>;
const css = (b: Box): CSSProperties => ({ left: b.x, top: b.y, width: b.w, height: b.h });

function Org({ all, floor }: { all: Box; floor: number }) {
  const k = useBeat(true, 9, 720, 2600), el = document.querySelector('[data-map]')?.parentElement, m = view(el ? boxOf(el) : all); if (floor - m.y > 160) m.h = Math.min(m.h, floor - m.y);
  const pal = [...document.querySelectorAll('button')].find((e) => shown(e) && e.textContent?.trim() === 'กล่องเปล่า'), pb = pal && boxOf(pal), src = pb && !small() && pb.y + pb.h < innerHeight ? { x: pb.x + pb.w * .7, y: pb.y + pb.h / 2 } : { x: m.x + 30, y: m.y + 26 };
  const w = Math.min(170, m.w * .4), h = 58, A = { x: m.x + m.w * .07, y: m.y + m.h * .42, w, h }, B = { x: m.x + m.w * .93 - w, y: m.y + m.h * .62, w, h };
  const a = { x: A.x + A.w, y: A.y + h / 2 }, b = { x: B.x, y: B.y + h / 2 }, bend = (b.x - a.x) / 2;
  const at = [src, src, mid(A), mid(A), src, mid(B), mid(B), a, b, b][k], drag = k === 2 || k === 1 ? 'ฝ่ายขาย' : k === 5 ? 'บัญชี' : undefined;
  return <><Tag b={all} />
    {k >= 3 && <div className="tr-node" style={css(A)}><i style={{ background: '#6E56CF' }} />ฝ่ายขาย</div>}{k >= 6 && <div className="tr-node" style={css(B)}><i style={{ background: '#1F9D63' }} />บัญชี</div>}
    {k >= 8 && <svg className="tr-line" aria-hidden="true"><path pathLength={1} d={`M${a.x} ${a.y}C${a.x + bend} ${a.y} ${b.x - bend} ${b.y} ${b.x - 4} ${b.y}`} /><path className="tip" d={`M${b.x - 12} ${b.y - 6}L${b.x - 3} ${b.y}L${b.x - 12} ${b.y + 6}`} /></svg>}
    <Pointer at={at} tap={[0, 1, 0, 2, 0, 0, 3, 4, 0, 5][k]} drag={drag} /></>;
}
function File({ all }: { all: Box; floor: number }) {
  const k = useBeat(true, 5, 760, 2400), fold = document.querySelector('section[aria-label="โฟลเดอร์"]'), f = view(fold ? boxOf(fold) : all), wide = !small();
  const from = { x: wide ? Math.min(f.x + f.w + 220, innerWidth - 60) : f.x + f.w * .75, y: f.y + f.h * (wide ? .8 : .3) }, row = { x: f.x + 12, y: f.y + f.h - 64, w: f.w - 24, h: 46 }, to = mid(row);
  return <><Tag b={all} />
    {k < 2 && <div className="tr-file" style={{ left: from.x - 60, top: from.y - 22 }}>สรุปงาน</div>}
    <div className="tr-fold" data-hot={k >= 2 && k < 4} style={css(row)}><svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="#B4690E" strokeWidth="1.5" strokeLinejoin="round"><path d="M2 4h4.500l1.500 2H14v7H2Z" /></svg>ลูกค้า{k >= 4 && <b className="tr-pop">+1</b>}</div>
    <Pointer at={[from, from, to, to, to, to][k]} tap={[0, 1, 0, 0, 2, 0][k]} drag={k === 1 || k === 2 || k === 3 ? 'สรุปงาน' : undefined} /></>;
}
function Lock({ all }: { all: Box; floor: number }) {
  const k = useBeat(true, 9, 620, 2600), c = { x: all.x + all.w * .3, y: all.y + Math.min(all.h * .5, 60) }, mw = 200, m = { x: Math.min(c.x + 6, innerWidth - mw - 12), y: c.y + 6 }, pick = { x: m.x + 90, y: m.y + 26 };
  return <><Tag b={all} />
    {k >= 4 && <div className="tr-lid" style={css(all)}><canvas data-gpose="lock" width="22" height="24" /><span className="tr-faces">{[0, 1, 2, 3].map((i) => <span key={i} data-on={k >= 6 + i}><canvas data-face={i} width="14" height="13" /></span>)}</span></div>}
    {k >= 2 && k < 4 && <div className="tr-menu" style={{ left: m.x, top: m.y, width: mw }}><span data-on={k === 3}>ล็อกกล่องนี้</span><span>ล็อก 30 นาที แล้วปลดเอง</span><span>ล็อกถึงสิ้นวันนี้</span></div>}
    {k < 5 && <Pointer at={[c, c, c, pick, pick][k] ?? c} tap={[0, 1, 0, 2, 0][k]} />}</>;
}

// ---------- แดชบอร์ดตัวอย่าง: เติมทีละกล่อง ผู้ใช้กดเพิ่มที่เหลือเอง จบแล้วเหลือกล่องเปล่า
const bar = (c: string, ...h: number[]) => <div className="tr-bars">{h.map((x, i) => <i key={i} style={{ height: x + '%', background: c, animationDelay: i * 50 + 'ms' }} />)}</div>;
const lines = (...c: string[]) => <div className="tr-rows">{c.map((x, i) => <span key={i}><i style={{ background: x }} /><u style={{ width: [72, 54, 63][i] + '%' }} /></span>)}</div>;
const TILES: { id: string; t: string; w: number; art: () => ReactNode }[] = [
  { id: 'flow', t: 'เส้นทางงาน', w: 4, art: () => <div className="tr-flow">{[['#F4F4F7', 'สั่งงาน'], ['#E6E9FF', 'กำลังทำ'], ['#FFF3DC', 'รอคุณ'], ['#E3F5EC', 'เสร็จ']].map(([c, t]) => <span key={t}><i style={{ background: c }} />{t}</span>)}</div> },
  { id: 'crew', t: 'สถานะ Agents', w: 2, art: () => <div className="tr-crew">{['excited', 'think', 'happy'].map((m, i) => { const M = component('Mascot'); return M ? <M key={m} app={['admin', 'siite', 'train'][i]} mood={m} gear="" play="loop" size="34px" radius="10px" /> : null; })}</div> },
  { id: 'done', t: 'งานเสร็จ', w: 3, art: () => bar('#6E56CF', 30, 45, 38, 60, 52, 74, 88) },
  { id: 'outs', t: 'ผลงานล่าสุด', w: 3, art: () => lines('#6E56CF', '#1F9D63', '#F5B800') },
  { id: 'dept', t: 'คืบหน้าแผนก', w: 2, art: () => <div className="tr-prog">{[80, 55, 35].map((w, i) => <span key={w}><i style={{ width: w + '%', background: ['#ED2B83', '#6E56CF', '#0000FF'][i] }} /></span>)}</div> },
  { id: 'subs', t: 'Subscription', w: 4, art: () => lines('#EE1C2E', '#0000FF', '#8A8D96') },
];
const AUTO = 3;
function Dash({ clear, onCleared, children }: { clear: boolean; onCleared: () => void; children: (n: number) => ReactNode }) {
  const [n, setN] = useState<string[]>([]), [at, setAt] = useState<Pt | null>(null), [tap, setTap] = useState(0), [drag, setDrag] = useState(''), grid = useRef<HTMLDivElement>(null), chips = useRef<HTMLDivElement>(null), auto = useRef(true), done = useRef(onCleared); done.current = onCleared;
  const [mine, setMine] = useState(false);
  const c = (root: HTMLElement | null, id: string) => { const e = root?.querySelector('[data-t="' + id + '"]'); return e ? mid(boxOf(e)) : null; };
  useEffect(() => {
    if (calm()) { setN(TILES.slice(0, AUTO).map((t) => t.id)); setMine(true); return; }
    let live = true; const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    (async () => { await wait(500); for (let i = 0; i < AUTO && live; i++) { const id = TILES[i].id; setAt(c(chips.current, id)); await wait(i ? 620 : 780); if (!live) return; setTap((x) => x + 1); setDrag(TILES[i].t); await wait(260); setAt(c(grid.current, id)); await wait(680); if (!live) return; setDrag(''); setN((x) => x.includes(id) ? x : [...x, id]); await wait(260); }
      if (!live) return; setAt(c(chips.current, TILES[AUTO].id)); await wait(700); if (live) setMine(true); auto.current = false; })();
    return () => { live = false; };
  }, []);
  useEffect(() => { if (!clear) return; setAt(null); const t = setTimeout(() => done.current(), calm() ? 0 : 1300); return () => clearTimeout(t); }, [clear]);
  const add = (id: string) => { if (n.includes(id) || clear) return; if (mine) setAt(null); if (n.length === TILES.length - 1) celebrate(); setN([...n, id]); };
  return <div className="tr-stage">
    <section className="tr-dash" aria-label="แดชบอร์ดตัวอย่าง" data-clear={clear}><header><b>Overview</b><span className="tr-eg">ตัวอย่าง</span></header>
      <div className="tr-grid" ref={grid}>{TILES.map((t, i) => <div key={t.id} data-t={t.id} className="tr-slot" data-full={n.includes(t.id)} style={{ '--w': t.w, '--i': i } as CSSProperties}>{n.includes(t.id) && <div className="tr-tile"><span>{t.t}</span>{t.art()}</div>}</div>)}</div>
      <div className="tr-chips" ref={chips} role="group" aria-label="เพิ่มกล่องตัวอย่าง">{TILES.map((t) => <button type="button" key={t.id} data-t={t.id} disabled={n.includes(t.id) || clear} data-nudge={mine && !n.includes(t.id)} onClick={() => add(t.id)}>{n.includes(t.id) ? '✓' : '+'} {t.t}</button>)}</div></section>
    {children(mine ? n.length : 0)}{at && <Pointer at={at} tap={tap} drag={drag} />}
  </div>;
}

// ---------- ตำแหน่งการ์ด: หาที่ว่างรอบจุดที่ชี้ ไม่มีที่ก็ชิดขอบล่าง
function place(b: Box | null, w: number, h: number): CSSProperties {
  const W = innerWidth, H = innerHeight, g = 18, fit = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
  if (!b) return { left: (W - w) / 2, top: Math.max(12, (H - h) / 2) };
  const left = fit(b.x + b.w / 2 - w / 2, 12, W - w - 12), top = fit(b.y + b.h / 2 - h / 2, 12, H - h - 12);
  if (b.y + b.h + g + h < H - 8) return { left, top: b.y + b.h + g }; if (b.y - g - h > 8) return { left, top: b.y - g - h };
  if (b.x + b.w + g + w < W - 8) return { left: b.x + b.w + g, top }; if (b.x - g - w > 8) return { left: b.x - g - w, top };
  return { left: fit(W / 2 - w / 2, 12, W - w - 12), top: H - h - 16 };
}

export function Tour({ page, uid, fresh }: { page: string; uid: string; fresh: boolean }) {
  const steps = useMemo(() => { const st = (window as any).__hooseEco4; return stepsFor(!!st?.get().joined || String(st?.cur()).startsWith('p_')); }, []);   // p_ = Workspace ที่เข้าร่วม
  const [i, setI] = useState(-1), [box, setBox] = useState<Box | null>(null), [ready, setReady] = useState(false), [going, setGoing] = useState(false), [clear, setClear] = useState(false), [size, setSize] = useState({ w: 380, h: 190 });
  const els = useRef<Element[]>([]), card = useRef<HTMLDivElement>(null), main = useRef<HTMLButtonElement>(null), root = useRef<HTMLDivElement>(null), dir = useRef(1), before = useRef<HTMLElement | null>(null);
  const s: Step | undefined = steps[i], key = KEY + uid, mark = useCallback((m: Mark) => { try { localStorage.setItem(key, JSON.stringify(m)); } catch {} }, [key]);

  useEffect(() => {
    let m: Mark = null; try { m = JSON.parse(localStorage.getItem(key) ?? 'null'); } catch {}
    const q = new URLSearchParams(location.search), asked = q.has('tour'); if (asked) { q.delete('tour'); history.replaceState(history.state, '', location.pathname + (q.size ? '?' + q : '')); }
    const at = resume(steps, page, m, fresh, asked, Date.now()); if (at >= 0) { before.current = document.activeElement as HTMLElement; setI(at); }
  }, [key, page, fresh, steps]);

  const close = useCallback(() => { mark('done'); setI(-1); before.current?.focus?.({ preventScroll: true }); }, [mark]);
  const go = useCallback((n: number) => {
    if (going) return; const to = steps[n]; if (!to) { close(); return; } dir.current = n < i ? -1 : 1; mark({ id: to.id, t: Date.now() }); setClear(false);
    if (to.page === page) { setI(n); return; }
    // ข้ามหน้า: เมาส์วิ่งไปกดเมนูก่อน แล้วหน้าใหม่ทำต่อจากขั้นที่จดไว้
    setGoing(true); const tab = [...document.querySelectorAll('[data-nav="' + to.page + '"]')].find((e) => shown(e)); els.current = tab ? [tab] : []; tab?.scrollIntoView({ block: 'nearest', inline: 'center' });
    setTimeout(() => { location.href = PATHS[to.page]; }, calm() ? 0 : 950);
  }, [close, going, i, mark, page, steps]);
  // กลับมาหน้าเดิมจากแคชของเบราว์เซอร์ ต้องเริ่มใหม่ ไม่ค้างที่กำลังไปหน้าอื่น
  useEffect(() => { const back = (e: PageTransitionEvent) => { if (e.persisted && going) location.reload(); }; addEventListener('pageshow', back); return () => removeEventListener('pageshow', back); }, [going]);

  // หาจุดที่ชี้ เลื่อนให้เห็น แล้วตามตำแหน่งไปตลอดเพราะหน้าจริงยังขยับได้
  useEffect(() => {
    if (!s) return; setReady(false); els.current = []; let live = true, tries = 0, raf = 0, t: ReturnType<typeof setTimeout>;
    const look = () => {
      if (!live) return; const found = (s.at ?? []).map(spot).filter((e): e is Element => !!e);
      if (s.at && !found.length) { if (++tries < 25) { t = setTimeout(look, 120); return; } if (s.opt || s.own) { go(i + dir.current); return; } }
      els.current = found;
      if (found.length) { found[0].scrollIntoView({ block: 'center', inline: 'nearest' }); const b = around(found)!, room = (card.current?.offsetHeight ?? 190) + 40; if (small() && b.y + b.h > innerHeight - room) scrollBy(0, Math.min(b.y - 90, b.y + b.h - (innerHeight - room))); }
      else scrollTo(0, 0);
      setBox(around(els.current)); setReady(true);
    };
    look();
    const follow = () => { const b = around(els.current.filter((e) => e.isConnected)); setBox((a) => same(a, b) ? a : b); raf = requestAnimationFrame(follow); }; raf = requestAnimationFrame(follow);
    return () => { live = false; clearTimeout(t); cancelAnimationFrame(raf); };
  }, [i, s]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => { const e = card.current; if (e && (e.offsetWidth !== size.w || e.offsetHeight !== size.h)) setSize({ w: e.offsetWidth, h: e.offsetHeight }); });
  useEffect(() => { if (ready && !going) main.current?.focus({ preventScroll: true }); }, [ready, i, going]);
  useEffect(() => { if (s?.scene === 'end') celebrate(); }, [s]);
  const open = i >= 0;
  useEffect(() => { document.documentElement.toggleAttribute('data-tour', open); return () => document.documentElement.removeAttribute('data-tour'); }, [open]);

  const next = () => { if (s?.scene === 'dash' && !clear) { setClear(true); return; } go(i + 1); };
  const act = useRef({ next, back: () => {}, close }); act.current = { next, back: () => { if (i > 0) go(i - 1); }, close };
  // ปุ่มลัด และกันไม่ให้หน้าข้างใต้รับแป้นพิมพ์หรือเมนูคลิกขวาระหว่างทัวร์
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if ((e.target as Element)?.closest?.('dialog')) return; e.stopImmediatePropagation();
      if (e.key === 'Escape') act.current.close(); else if (e.key === 'ArrowRight') act.current.next(); else if (e.key === 'ArrowLeft') act.current.back();
      else if (e.key === 'Tab') { const all = [...(root.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])]; if (!all.length) return; e.preventDefault(); const at = all.indexOf(document.activeElement as HTMLElement); all[(at + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus(); }
    }, menu = (e: Event) => { if ((e.target as Element)?.closest?.('.tr')) { e.preventDefault(); e.stopImmediatePropagation(); } };
    addEventListener('keydown', key, true); addEventListener('contextmenu', menu, true); return () => { removeEventListener('keydown', key, true); removeEventListener('contextmenu', menu, true); };
  }, [open]);

  if (!s) return null;
  const b = box && { x: box.x - PAD, y: box.y - PAD, w: box.w + PAD * 2, h: box.h + PAD * 2 }, middle = s.scene === 'hello' || s.scene === 'end', stage = s.scene === 'dash' && !going, lit = b && (going || (!middle && !stage)) ? b : null;
  const inner = steps.filter((x) => x.scene !== 'hello' && x.scene !== 'end'), n = inner.indexOf(s), after = steps[i + 1], names: Record<string, string> = { Structure: 'โครงสร้าง', Office: 'ออฟฟิศ', Data: ' Agents', Library: ' Library', Main: ' Overview' };
  const label = s.scene === 'hello' ? 'เริ่มทัวร์' : s.scene === 'end' ? 'เริ่มใช้งาน' : after && after.page !== page ? 'ไปหน้า' + names[after.page] : 'ต่อไป';
  // ฉากล็อกมีเมนูคลิกขวาห้อยลงมา ต้องเผื่อที่ให้
  const spotAt = place(lit && s.scene === 'lock' ? { ...lit, h: lit.h + 118 } : lit, size.w, size.h);
  const body = (added = 0) => {
    const title = stage && clear ? 'จบแล้วเหลือกล่องเปล่า' : s.title, text = stage && clear ? 'พร้อมให้คุณใส่ข้อมูลจริง' : stage && added >= TILES.length ? 'ครบแล้ว นี่คือภาพรวมเมื่อทุกอย่างเดินอยู่' : stage && added ? 'ลองกดเพิ่มกล่องที่เหลือด้วยตัวเอง' : s.touch && matchMedia('(pointer: coarse)').matches ? s.touch : s.text;
    return <div ref={card} key={middle ? s.id : 'card'} className={'tr-card' + (middle ? ' tr-big' : '')} data-show={ready && !going} style={stage ? undefined : spotAt}>
      <div className="tr-say"><span className="tr-pink"><Pink key={s.mood} mood={s.mood} size={middle ? 96 : 56} /></span><div aria-live="polite"><h2 id="tr-title">{title}</h2><p>{text}</p></div></div>
      {n >= 0 && <div className="tr-dots" role="img" aria-label={`ขั้น ${n + 1} จาก ${inner.length}`}>{inner.map((x, k) => <i key={x.id} data-on={k <= n} />)}</div>}
      <div className="tr-foot">{s.scene === 'end' ? <button type="button" className="tr-ghost" onClick={() => { mark('done'); location.href = PATHS.Structure; }}>วางโครงสร้างแรก</button> : <button type="button" className="tr-ghost" onClick={close}>ข้ามทัวร์</button>}<span />
        {n >= 0 && <button type="button" className="tr-ghost" onClick={() => go(i - 1)} disabled={clear}>ย้อนกลับ</button>}<button type="button" ref={main} className="tr-main" onClick={next} disabled={clear}>{label}</button></div>
    </div>;
  };
  const tip = lit && low(lit), Show = { org: Org, file: File, lock: Lock }[s.scene as 'org' | 'file' | 'lock'];
  return createPortal(<div className="tr" ref={root} role="dialog" aria-modal="true" aria-labelledby="tr-title" data-scene={going ? 'go' : s.scene ?? 'spot'}>
    <div className="tr-dim" data-hole={!!lit} />
    {lit && <div className="tr-hole" data-go={going} style={css(lit)} />}
    {!going && ready && Show && lit && <Show key={s.id} all={lit} floor={typeof spotAt.top === 'number' && spotAt.top > lit.y ? spotAt.top - 12 : innerHeight} />}
    {tip && (going || !Show) && ready && <Pointer at={tip} tap={going ? 'go' : s.id} />}
    {stage ? <Dash key="dash" clear={clear} onCleared={() => go(i + 1)}>{body}</Dash> : body()}
  </div>, document.body);
}
