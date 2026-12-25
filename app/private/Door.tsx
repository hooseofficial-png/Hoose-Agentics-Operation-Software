'use client';
// ประตูห้องทำงานแบบพิกเซล: ตัว Q มองลอดช่องกระจก ตามองตามเมาส์ · เอื้อมไปที่ปุ่มเข้า ไฟใต้ประตูสว่างขึ้น
import { useEffect, useRef, useState } from 'react';
import type { View } from './Closed';

const Q = ['..#######..', '.#########.', '###....####', '##......###', '##......###', '##......###', '##......###', '##......###', '#########..', '.########..', '..#######..'];
const CELLS = Q.flatMap((row, y) => [...row].flatMap((c, x) => c === '#' ? [`M${x} ${y}h1v1h-1z`] : [])).join('');

export function Door({ view, near }: { view: View; near: boolean }) {
  const box = useRef<SVGSVGElement>(null), [look, setLook] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const move = (e: PointerEvent) => {
      const r = box.current?.getBoundingClientRect(); if (!r) return;
      const at = (v: number, step: number) => Math.max(-1, Math.min(1, Math.round(v / step)));
      const x = at(e.clientX - r.left - r.width / 2, 160), y = at(e.clientY - r.top - r.height / 3, 140);
      setLook((o) => o.x === x && o.y === y ? o : { x, y });
    };
    addEventListener('pointermove', move); return () => removeEventListener('pointermove', move);
  }, []);
  return (<svg ref={box} className="pv-door" data-view={view} data-near={near} viewBox="0 0 72 60" shapeRendering="crispEdges" aria-hidden="true">
    <path className="pv-glow" d="M20 55h32v1h3v1h4v1h5v1h-56v-1h5v-1h4v-1h3z" />
    <path fill="#1A1B1D" d="M18 2h36v53h-36z" />
    <path fill="#0E0F10" d="M20 4h32v51h-32z" />
    <path fill="#232427" d="M21 5h30v49h-30z" />
    <path fill="#2D2F33" d="M21 5h30v1h-30zM21 5h1v49h-1z" />
    <path fill="#191A1C" d="M26 33h20v16h-20z" /><path fill="#2D2F33" d="M26 48h20v1h-20zM45 33h1v16h-1z" />
    <path fill="#3A3C41" d="M26 9h20v19h-20z" /><path className="pv-glass" d="M27 10h18v17h-18z" />
    <svg x="27" y="10" width="18" height="17" viewBox="0 0 18 17">
      <g className="pv-q"><g transform="translate(3 4)">
        <path fill="#E6E6E6" d={CELLS} />
        <g className="pv-eyes" style={{ transform: `translate(${look.x}px, ${look.y}px)` }}><rect className="qk-lid" x="3.5" y="4.5" width="1" height="2" fill="#E6E6E6" /><rect className="qk-lid" x="5.5" y="4.5" width="1" height="2" fill="#E6E6E6" /></g>
      </g></g>
    </svg>
    <path fill="#5A5D63" d="M47 34h2v5h-2z" />
    <path fill="#1A1B1D" d="M58 25h7v11h-7z" /><path fill="#3A3C41" d="M59 29h1v1h-1zM61 29h1v1h-1zM63 29h1v1h-1zM59 31h1v1h-1zM61 31h1v1h-1zM63 31h1v1h-1zM59 33h1v1h-1zM61 33h1v1h-1zM63 33h1v1h-1z" />
    <path className="pv-led" d="M59 26h5v1h-5z" />
    <path fill="#1F1F1F" d="M0 55h20v1h-20zM52 55h20v1h-20z" />
    <path className="pv-light" d="M21 54h30v1h-30z" />
  </svg>);
}
