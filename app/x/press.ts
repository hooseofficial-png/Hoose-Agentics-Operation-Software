// กดค้างด้วยนิ้วหรือปากกา = เมนูคลิกขวา · Safari บน iPhone และ iPad ไม่ส่ง contextmenu ให้เว็บเมื่อกดค้าง (Chrome บน Android ส่งเอง)
// ใช้เฉพาะจุดที่มีเมนูของเราเอง: แผนที่ออฟฟิศ ผังโครงสร้าง และโฟลเดอร์ใน Library
const SPOT = '#office-map,[data-map],[data-folder]', HOLD = 550, SLIP = 10;
let on = false;
export function longPress() {
  if (on) return; on = true;
  let timer: ReturnType<typeof setTimeout> | undefined, start: PointerEvent | null = null, eat = 0; const down = new Set<number>();
  const stop = () => { clearTimeout(timer); start = null; };
  // กันกล่องคัดลอกและการเลือกข้อความของ iOS ขึ้นทับเมนู
  const css = document.createElement('style'); css.textContent = `@media (pointer:coarse){#office-map,[data-map] [data-node],[data-map] [data-link],[data-folder]{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}}`; document.head.append(css);
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return; eat = 0; down.add(e.pointerId); stop(); if (down.size > 1) return;   // สองนิ้ว = ซูม
    const at = e.target as Element; if (!at.closest?.(SPOT) || at.closest('input,textarea,select,[contenteditable="true"],[role="menu"]')) return;
    start = e; timer = setTimeout(() => {
      const s = start; stop(); if (!s) return; eat = Infinity;
      // จบการลากที่เริ่มตอนแตะก่อน ไม่ให้กล่องขยับตามนิ้วหลังเมนูเปิด
      at.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: s.pointerId, pointerType: s.pointerType }));
      at.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: s.clientX, clientY: s.clientY, button: 2 }));
    }, HOLD);
  }, true);
  addEventListener('pointermove', (e) => { if (start && e.pointerId === start.pointerId && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > SLIP) stop(); }, true);
  for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, (e) => { if (!e.isTrusted) return; down.delete(e.pointerId); stop(); if (eat) eat = Date.now() + 400; }, true);
  // เบราว์เซอร์ส่งเมนูมาเองแล้ว ไม่ต้องส่งซ้ำ · ถ้าของเราเปิดไปก่อน ตัวที่ตามมาไม่ต้องเปิดอีก
  addEventListener('contextmenu', (e) => { if (!e.isTrusted) return; if (eat) { e.preventDefault(); e.stopImmediatePropagation(); } stop(); }, true);
  // ยกนิ้วหลังกดค้างไม่นับเป็นการแตะปุ่มใต้นิ้ว รวมทั้งเมนูที่เพิ่งเปิดตรงนั้น · แตะครั้งใหม่ใช้ได้ทันที
  addEventListener('click', (e) => { if (eat && Date.now() < eat) { e.preventDefault(); e.stopImmediatePropagation(); } eat = 0; }, true);
}
