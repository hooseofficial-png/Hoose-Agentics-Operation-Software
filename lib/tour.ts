// ทัวร์ครั้งแรก: ลำดับ ข้อความ และจุดที่ชี้ · หน้าจออยู่ที่ app/x/Tour.tsx
// ของตัวอย่างในทัวร์วาดบนหน้าจอเท่านั้น ห้ามเขียนลง Store และห้ามใส่ตัวเลขที่ดูเหมือนผลจริง
export type Spot = { css?: string; text?: string };   // css = ตัวแรกที่มองเห็น · text = ปุ่มที่ขึ้นต้นด้วยข้อความนี้
export type Scene = 'hello' | 'dash' | 'org' | 'file' | 'lock' | 'end';
export type Step = { id: string; page: string; title: string; text: string; touch?: string; mood: string; at?: Spot[]; scene?: Scene; own?: boolean; opt?: boolean };
export const STEPS: Step[] = [
  { id: 'hello', page: 'Main', scene: 'hello', mood: 'excited', title: 'สวัสดี ฉันคือผู้ช่วยกลางของคุณ', text: 'ขอพาดู Quark ทีละหน้า ใช้เวลาราว 2 นาที' },
  { id: 'dash', page: 'Main', scene: 'dash', mood: 'happy', title: 'Overview ตอนมีงานเดิน', text: 'เลือกกล่องที่อยากเห็น แล้ววางลงแดชบอร์ด' },
  { id: 'edit', page: 'Main', mood: 'wink', at: [{ text: 'Edit dashboard' }], opt: true, title: 'จัดกล่องจริงของคุณ', text: 'เพิ่ม ย้าย หรือลบกล่องได้จากปุ่มนี้ ข้อมูลเข้ามาเองเมื่อเริ่มใช้งาน' },
  { id: 'org', page: 'Structure', scene: 'org', mood: 'happy', at: [{ css: 'section[aria-label="ผัง"]' }, { css: 'section[aria-label="ทั้งหมด"]' }], title: 'วางโครงสร้างการทำงาน', text: 'ลากกล่องหรือทีมลงผัง แล้วโยงลูกศรว่าใครส่งงานให้ใคร' },
  { id: 'process', page: 'Structure', mood: 'think', at: [{ text: '+ Process' }], title: 'กำหนดขั้นตอนให้ Agents', text: 'สร้าง Process แล้วเลือก Agents ที่ต้องทำตามขั้นตอนนี้' },
  { id: 'goal', page: 'Office', mood: 'happy', at: [{ text: '◎ Objective' }], title: 'ออฟฟิศที่ Agents ทำงาน', text: 'ตั้ง Objective ให้ทุกแผนกเห็นเป้าหมายเดียวกัน' },
  { id: 'order', page: 'Office', mood: 'wink', at: [{ text: '+ สั่งงาน' }], opt: true, title: 'สั่งงานเมื่อพร้อม', text: 'เลือกแผนกหรือ Agent แล้วพิมพ์งาน เห็น credits ก่อนกดเริ่มทุกครั้ง' },
  { id: 'library', page: 'Library', scene: 'file', mood: 'happy', at: [{ css: 'section[aria-label="โฟลเดอร์"]' }, { css: 'section[aria-label="รายการ"]' }], title: 'Library เก็บผลงานและข้อมูล', text: 'งานที่เสร็จแล้วเข้ามาที่นี่ ลากใส่โฟลเดอร์เพื่อจัดกลุ่มได้' },
  { id: 'import', page: 'Data', mood: 'excited', at: [{ css: '[data-pilot="import"]' }], title: 'นำเข้า Agents ของคุณ', text: 'กด Import แล้ววาง API key ของ Agent ตัวนั้นจะเข้ามาอยู่ในทีม' },
  { id: 'guard', page: 'Main', mood: 'normal', own: true, at: [{ css: '[data-pilot="guard"]' }], title: 'Security guard เฝ้า Workspace', text: 'กดที่นี่เพื่อเปิดใช้ยาม แล้วตั้ง Passcode ด้วยหน้ายาม 4 หน้า' },
  { id: 'lock', page: 'Main', scene: 'lock', mood: 'wow', own: true, at: [{ css: '[data-box]' }], title: 'ล็อกสิ่งที่ไม่อยากให้เห็น', text: 'คลิกขวาที่กล่องแล้วเลือกล็อก ใส่ Passcode เมื่อต้องการเปิด', touch: 'ใช้คอมพิวเตอร์ คลิกขวาที่กล่องแล้วเลือกล็อก ใส่ Passcode เมื่อต้องการเปิด' },
  { id: 'end', page: 'Main', scene: 'end', mood: 'laugh', title: 'พร้อมเริ่มแล้ว', text: 'เริ่มจากวางโครงสร้างทีม ดูทัวร์นี้อีกครั้งได้จากเมนูบัญชีมุมขวาบน' },
];
export const stepsFor = (joined: boolean) => STEPS.filter((s) => !joined || !s.own);   // ใน Workspace ของคนอื่น ล็อกกล่องไม่ได้

// ค้างไว้ที่ขั้นไหน · จำต่อบัญชีในเบราว์เซอร์ · เกินครึ่งชั่วโมงถือว่าเลิกกลางทาง
export type Mark = { id: string; t: number } | 'done' | null;
export const STALE = 30 * 60_000;
/** ขั้นที่ต้องเปิดเมื่อโหลดหน้านี้ · -1 = ไม่เปิดทัวร์ */
export function resume(steps: Step[], page: string, mark: Mark, fresh: boolean, asked: boolean, now: number): number {
  if (asked && page === 'Main') return 0;
  if (mark && mark !== 'done' && now - mark.t < STALE) { const i = steps.findIndex((s) => s.id === mark.id); return i >= 0 && steps[i].page === page ? i : -1; }
  return mark !== 'done' && fresh && page === 'Main' ? 0 : -1;
}
