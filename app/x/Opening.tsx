// หน้าระหว่างเปิดแอป: มาสคอต Q เดินอยู่กับที่จนหน้าจริงพร้อม · ขยับด้วย CSS ล้วน จึงเดินได้ตั้งแต่ก่อนโค้ดของหน้าโหลดเสร็จ และไม่ทำให้เปิดช้าลง
// รูปมาจาก Brand kit รุ่นพื้นขาว ส่วนขาเติมเฉพาะหน้านี้ · ตาเลื่อนไปทางขวาหนึ่งช่องเพราะเดินไปทางขวา
import './opening.css';

const LEG = 'M4 10h2v3h1v1h-3z';

export function Opening() {
  return (<main className="op" aria-busy="true">
    <svg className="op-q" viewBox="-3 -2 18 18" shapeRendering="crispEdges" aria-hidden="true">
      <path className="op-ground" d="M-3 14h4v1h-4zM3 14h2v1h-2zM8 14h5v1h-5zM15 14h4v1h-4zM21 14h2v1h-2zM26 14h5v1h-5z" />
      <path className="op-far" d={LEG} />
      <path className="op-near" d={LEG} />
      <g className="op-body">
        <path fill="#9A9A9A" d="M9 9H12V12H9Z" />
        <path fill="#27272A" d="M2 0H9V1H10V2H11V8H9V3H8V2H3V3H2V8H3V9H8V11H2V10H1V9H0V2H1V1H2Z" />
        <path className="op-eyes" fill="#27272A" d="M5 4H6V7H5ZM7 4H8V7H7Z" />
      </g>
    </svg>
    <p role="status">กำลังเปิด…</p>
    <p className="op-slow">ใช้เวลานานกว่าปกติ <a href="">ลองใหม่</a></p>
  </main>);
}
