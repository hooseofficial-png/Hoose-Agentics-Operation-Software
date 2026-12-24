'use client';
// เปลี่ยนหน้าจอในหน้าเดียว: ชุดเดิมเลื่อนออกก่อน แล้วชุดใหม่เลื่อนเข้า
import { useEffect, useRef, useState } from 'react';
export function useSwap<T extends string>(first: T) {
  const [at, setAt] = useState<T>(first), [dir, setDir] = useState<'next' | 'back'>('next'), [leaving, setLeaving] = useState(false), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const go = (to: T, d: 'next' | 'back' = 'next') => {
    clearTimeout(timer.current); setDir(d);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setAt(to); return; }
    setLeaving(true); timer.current = setTimeout(() => { setAt(to); setLeaving(false); scrollTo(0, 0); }, 160);
  };
  return { at, go, set: setAt, form: { key: at, 'data-dir': dir, className: 'qk-form' + (leaving ? ' qk-leave' : '') } };
}
