// โครงหน้าเข้าสู่ระบบและเริ่มใช้งานของ QUARK: ฟอร์มซ้าย ภาพขวา · สไตล์อยู่ใน app/auth.css
import '../auth.css';
import Alive from './Alive';

export const Mark = ({ size }: { size?: number }) => (<svg width={size} height={size} viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true">
  <path fill="#fff" d="M2 0H9V1H10V2H11V8H9V3H8V2H3V3H2V8H3V9H8V11H2V10H1V9H0V2H1V1H2Z" />
  <path className="qk-bit" fill="#8A8A8A" d="M4 4H5V7H4ZM6 4H7V7H6Z" /><path fill="#8A8A8A" d="M9 9H12V12H9Z" />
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
      <div className="qk-top"><span className="qk-brand"><Mark size={14} />Quark</span>{top}</div>
      <div className="qk-mid">{children}</div>
      {bottom}
    </div>
    <aside className="qk-right" aria-hidden="true"><Pixels live={!art} />{art ?? <Alive />}</aside>
  </main>);
}
