'use client';
// ตัว Q ฝั่งขวาที่ดูมีชีวิต: ประกอบร่าง ลอย กระพริบตา มองตามเมาส์ หลับตาตอนพิมพ์รหัส กดแล้วกระโดด
import { useEffect, useRef, useState } from 'react';

// ตาราง 12×12 ของโลโก้ (# = ตัว Q) · ช่องหนึ่ง = 2 หน่วยใน viewBox เพื่อให้ตาขยับได้ครึ่งช่อง
const BODY = ['..#######...', '.#########..', '###....###..', '##......##..', '##......##..', '##......##..', '##......##..', '##......##..', '#########...', '.########...', '..#######...'];
const CELLS = BODY.flatMap((row, y) => [...row].flatMap((c, x) => c === '#' ? [{ x, y }] : []));

type Face = { x: number; y: number; eyes: 'open' | 'closed' | 'happy' };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));

export default function Alive() {
  const box = useRef<HTMLDivElement>(null);
  const [face, setFace] = useState<Face>({ x: 0, y: 0, eyes: 'open' });
  const [hop, setHop] = useState(false);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let moved = 0, typing: HTMLInputElement | null = null;
    const set = (next: Face) => setFace((f) => f.x === next.x && f.y === next.y && f.eyes === next.eyes ? f : next);
    // ช่องรหัสผ่าน (รวมตอนกด "แสดง") = หลับตา · ช่องอื่น = หันไปดูฟอร์ม และเหลือบตามตัวอักษร
    const watch = () => {
      if (!typing) return false;
      if (/password/.test(typing.autocomplete) || typing.type === 'password') set({ x: 0, y: 1, eyes: 'closed' });
      else set({ x: clamp(-2 + typing.value.length / 8, -2, 0), y: 1, eyes: 'open' });
      return true;
    };
    const focus = () => { const el = document.activeElement; typing = el instanceof HTMLInputElement ? el : null; if (!watch()) set({ x: 0, y: 0, eyes: 'open' }); };
    const blur = () => setTimeout(focus);
    const move = (e: PointerEvent) => {
      const r = box.current?.getBoundingClientRect();
      if (!r || !r.width || typing) return;
      moved = Date.now();
      set({ x: clamp((e.clientX - r.left - r.width / 2) / 90, -2, 2), y: clamp((e.clientY - r.top - r.height / 2) / 130, -1, 2), eyes: 'open' });
    };
    const idle = setInterval(() => {
      if (typing || Date.now() - moved < 2500) return;
      const look = [[0, 0], [0, 0], [-2, 0], [2, 0], [1, -1], [-1, 1], [0, 2]][Math.floor(Math.random() * 7)];
      set({ x: look[0], y: look[1], eyes: Math.random() < .08 ? 'happy' : 'open' });
    }, 1700);
    document.addEventListener('focusin', focus); document.addEventListener('focusout', blur);
    document.addEventListener('input', watch); addEventListener('pointermove', move);
    focus();
    return () => {
      clearInterval(idle);
      document.removeEventListener('focusin', focus); document.removeEventListener('focusout', blur);
      document.removeEventListener('input', watch); removeEventListener('pointermove', move);
    };
  }, []);

  const eyes = hop ? 'happy' : face.eyes;
  return (<div className="qk-alive" ref={box}>
    <svg viewBox="-6 -8 36 36" shapeRendering="crispEdges" aria-hidden="true">
      <ellipse className="qk-shadow" cx="11" cy="26" rx="10" ry="1" />
      <g className="qk-float"><g className={hop ? 'qk-jump' : undefined} onAnimationEnd={(e) => { if (e.animationName === 'qk-jump') setHop(false); }} onClick={() => setHop(true)}>
        <rect x="0" y="0" width="22" height="22" fill="transparent" />
        {CELLS.map(({ x, y }, i) => <rect key={i} className="qk-cell" x={x * 2} y={y * 2} width="2.04" height="2.04"
          style={{ '--dx': `${((i * 37) % 23) - 11}px`, '--dy': `${((i * 53) % 19) - 9}px`, animationDelay: `${(i * 29) % 67 * 9}ms` } as React.CSSProperties} />)}
        <g className="qk-eyes" style={{ transform: `translate(${face.x}px, ${face.y}px)` }}>
          {[8, 12].map((x) => eyes === 'open' ? <rect key={x} className="qk-lid" x={x} y="8" width="2" height="6" />
            : eyes === 'closed' ? <rect key={x} x={x - .5} y="12" width="3" height="1" />
              : <path key={x} d={`M${x - .5} 11h1v-1h2v1h1v2h-1v-1h-2v1h-1z`} />)}
        </g>
      </g></g>
      <rect className="qk-buddy" x="18" y="18" width="6" height="6" />
      {[[-4, 16, 0], [25, 6, 1.3], [3, -5, 2.6], [27, 19, 3.4], [-3, 1, 4.5], [17, -6, 5.6]].map(([x, y, d]) =>
        <rect key={d} className="qk-spark" x={x} y={y} width="1" height="1" style={{ animationDelay: `${d}s` }} />)}
    </svg>
  </div>);
}
