// เอฟเฟกต์ฉลองเล็กๆ ตอนงานเสร็จ และป้ายแจ้งสั้นๆ · ไม่เล่นถ้าผู้ใช้ตั้งให้ลดการเคลื่อนไหว
const COLORS = ['#6E56CF', '#0000FF', '#E93D82', '#1F9D63', '#F5B800', '#EE1C2E'];
let last = 0;
export function celebrate(x?: number, y?: number) {
  if (typeof window === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const now = Date.now(); if (now - last < 900) return; last = now;
  const cv = document.createElement('canvas'), dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr; cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483000';
  document.body.appendChild(cv); const c = cv.getContext('2d')!; c.scale(dpr, dpr);
  const ox = x ?? W / 2, oy = y ?? H * 0.42;
  const bits = Array.from({ length: 46 }, (_, i) => { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = 5 + Math.random() * 6; return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: 4 + Math.round(Math.random() * 3), c: COLORS[i % COLORS.length], r: Math.random() * 6 }; });
  const t0 = performance.now();
  const step = (t: number) => {
    const k = (t - t0) / 1200; c.clearRect(0, 0, W, H);
    for (const b of bits) { b.vy += 0.28; b.vx *= 0.985; b.x += b.vx; b.y += b.vy; c.globalAlpha = Math.max(0, 1 - k); c.fillStyle = b.c; c.fillRect(Math.round(b.x), Math.round(b.y), b.s, b.s); }
    if (k < 1) requestAnimationFrame(step); else cv.remove();
  };
  requestAnimationFrame(step);
}
export function toast(text: string, kind: 'ok' | 'bad' = 'ok') {
  const d = document.createElement('div'); d.setAttribute('role', kind === 'bad' ? 'alert' : 'status'); d.textContent = text;
  d.style.cssText = `position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483001;max-width:min(520px,calc(100vw - 32px));padding:12px 18px;border-radius:14px;background:${kind === 'bad' ? '#D93036' : '#18181B'};color:#fff;font:500 13px/1.45 Inter,'Noto Sans Thai',system-ui,sans-serif;box-shadow:0 20px 40px -16px rgba(16,16,24,.45);animation:pop8 .22s ease-out both`;
  document.body.appendChild(d); setTimeout(() => d.remove(), kind === 'bad' ? 6000 : 3200);
}
