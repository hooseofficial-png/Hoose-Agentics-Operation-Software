// โครงหน้าเข้าสู่ระบบและเริ่มใช้งานของ QUARK: ฟอร์มซ้าย ภาพขวา · สไตล์อยู่ใน app/auth.css
import '../auth.css';
import Alive from './Alive';

// โลโก้ QUARK: ห้องทำงานมุมฉากแบบพิกเซล (เจ้าของเลือก 25 ธ.ค. 2026) · รูปเดียวกับ app/icon.svg และแถบบนในแอป
export const Mark = ({ size }: { size?: number }) => (<svg width={size} height={size} viewBox="-20.0 -16.0 40 40" shapeRendering="crispEdges" aria-hidden="true">
  <path fill="#C4C4C4" d="M-1 -14h1v1h-1zM-3 -13h3v1h-3zM-5 -12h5v1h-5zM-7 -11h7v1h-7zM-9 -10h9v1h-9zM-11 -9h11v1h-11zM-13 -8h13v1h-13zM-15 -7h15v1h-15zM-17 -6h17v1h-17zM-19 -5h19v1h-19zM-20 -4h20v1h-20zM-20 -3h20v1h-20zM-20 -2h20v1h-20zM-20 -1h20v1h-20zM-20 0h20v1h-20zM-20 1h20v1h-20zM-20 2h19v1h-19zM-20 3h17v1h-17zM-20 4h15v1h-15zM-20 5h13v1h-13zM-20 6h11v1h-11zM-20 7h9v1h-9zM-20 8h7v1h-7zM-20 9h5v1h-5zM-8 9h1v1h-1zM-20 10h3v1h-3zM-8 10h3v1h-3zM-20 11h1v1h-1zM-8 11h5v1h-5zM-8 12h7v1h-7zM-8 13h8v1h-8zM-7 14h7v1h-7zM-5 15h5v1h-5zM-3 16h3v1h-3zM-1 17h1v1h-1z" />
  <path fill="#4C4C4C" d="M0 -14h1v1h-1zM0 -13h3v1h-3zM0 -12h5v1h-5zM0 -11h7v1h-7zM0 -10h9v1h-9zM0 -9h11v1h-11zM0 -8h13v1h-13zM0 -7h15v1h-15zM0 -6h17v1h-17zM0 -5h19v1h-19zM0 -4h20v1h-20zM0 -3h20v1h-20zM0 -2h20v1h-20zM0 -1h20v1h-20zM0 0h20v1h-20zM0 1h20v1h-20zM1 2h19v1h-19zM3 3h17v1h-17zM5 4h15v1h-15zM7 5h13v1h-13zM9 6h11v1h-11zM11 7h9v1h-9zM13 8h7v1h-7zM7 9h1v1h-1zM15 9h5v1h-5zM5 10h3v1h-3zM17 10h3v1h-3zM3 11h5v1h-5zM19 11h1v1h-1zM1 12h7v1h-7zM0 13h8v1h-8zM0 14h7v1h-7zM0 15h5v1h-5zM0 16h3v1h-3zM0 17h1v1h-1z" />
  <path fill="#8A8A8A" d="M-1 2h2v1h-2zM-3 3h6v1h-6zM-5 4h10v1h-10zM-7 5h6v1h-6zM1 5h6v1h-6zM-9 6h6v1h-6zM3 6h6v1h-6zM-11 7h6v1h-6zM5 7h6v1h-6zM-13 8h6v1h-6zM7 8h6v1h-6zM-15 9h7v1h-7zM8 9h7v1h-7zM-17 10h9v1h-9zM8 10h9v1h-9zM-19 11h11v1h-11zM8 11h11v1h-11zM-19 12h11v1h-11zM8 12h11v1h-11zM-17 13h9v1h-9zM8 13h9v1h-9zM-15 14h8v1h-8zM7 14h8v1h-8zM-13 15h8v1h-8zM5 15h8v1h-8zM-11 16h8v1h-8zM3 16h8v1h-8zM-9 17h8v1h-8zM1 17h8v1h-8zM-7 18h14v1h-14zM-5 19h10v1h-10zM-3 20h6v1h-6zM-1 21h2v1h-2z" />
  <path fill="#FFFFFF" d="M-1 5h2v1h-2zM-3 6h6v1h-6zM-5 7h10v1h-10zM-7 8h14v1h-14zM-7 9h14v1h-14zM-5 10h10v1h-10zM-3 11h6v1h-6zM-1 12h2v1h-2z" />
</svg>);

// พื้นพิกเซลไล่เฉดของฝั่งขวา · คำนวณครั้งเดียว ผลเท่ากันทั้ง server และ browser
const SHADE = ['#000', '#040404', '#080808', '#0C0C0C', '#101010', '#141414', '#181818', '#1D1D1D', '#222'];
const CELLS = SHADE.map((_, k) => { let d = ''; for (let y = 0; y < 15; y++) for (let x = 0; x < 12; x++) if (Math.max(0, Math.min(8, Math.round(4 * (x / 11 + y / 14) + ((x * 37 + y * 61) % 17) / 10 - .8))) === k) d += `M${x} ${y}h1v1h-1z`; return d; });
const Pixels = ({ live }: { live: boolean }) => (<svg className="qk-px" viewBox="0 0 12 15" preserveAspectRatio="xMidYMid slice" shapeRendering="crispEdges">{CELLS.map((d, k) => <path key={k} fill={SHADE[k]} d={d} />)}
  {live && Array.from({ length: 16 }, (_, i) => <rect key={i} className="qk-twinkle" x={(i * 7 + 2) % 12} y={(i * 11 + 1) % 15} width="1" height="1" style={{ animationDelay: `${(i * 13) % 16 * .45}s` }} />)}
</svg>);

export function Shell({ children, top, bottom, art, out }: { children: React.ReactNode; top?: React.ReactNode; bottom?: React.ReactNode; art?: React.ReactNode; out?: boolean }) {
  return (<main className={'qk' + (out ? ' qk-out' : '')}>
    <div className="qk-left">
      <div className="qk-top"><span className="qk-brand"><Mark size={22} />Quark</span>{top}</div>
      <div className="qk-mid">{children}</div>
      {bottom}
    </div>
    <aside className="qk-right" aria-hidden="true"><Pixels live={!art} />{art ?? <Alive />}</aside>
  </main>);
}
