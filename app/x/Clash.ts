// ถามเมื่อของชิ้นเดียวกันถูกแก้จากสองที่ · ไม่มีปุ่มปิด เพราะต้องเลือกก่อนบันทึกต่อ แต่ทางเลือกแรกไม่ทิ้งงานของใคร
import type { Clash } from '@/lib/merge';
const PART: Record<string, string> = { assets: 'ผลงานและ Agents', folders: 'โฟลเดอร์ลูกค้า', data: 'ข้อมูลของ Agents', sources: 'แหล่งข้อมูล', flows: 'Process', teams: 'ทีม', org: 'โครงสร้าง', mem: 'คำสอน', jobs: 'My jobs', chat: 'แชต', outs: 'ผลงานทีม', members: 'สมาชิก', trash: 'ถังขยะ', lock: 'Passcode ยาม', locks: 'กล่องที่ล็อก', meet: 'การประชุม', run: 'การลองคิด', links: 'ลิงก์' };
export function askClash(ws: string, clash: Clash[]): Promise<'both' | 'mine' | 'theirs'> {
  return new Promise((done) => {
    const d = document.createElement('dialog'), el = (t: string, css: string, text = '') => { const e = document.createElement(t); e.style.cssText = css; e.textContent = text; return e; };
    d.style.cssText = "box-sizing:border-box;width:min(480px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;padding:24px;border:1px solid #ECECF0;border-radius:20px;background:#fff;color:#18181B;font:14px/1.55 Inter,'Noto Sans Thai',system-ui,sans-serif;box-shadow:0 24px 60px -20px rgba(16,16,24,.35)"; d.setAttribute('aria-labelledby', 'eco-clash'); d.dataset.clash = '1';
    const h = el('h2', 'margin:0 0 6px;font-size:18px;font-weight:600', '“' + ws + '” ถูกแก้จากสองที่'); h.id = 'eco-clash';
    const ul = el('ul', 'margin:12px 0 18px;padding:12px 14px 12px 30px;border-radius:14px;background:#FAFAFB'); for (const c of clash.slice(0, 5)) ul.append(el('li', '', (PART[c.key] ?? 'การตั้งค่า') + (c.name && !/^[\w:-]{8,}$/.test(c.name) ? ': ' + c.name : ''))); if (clash.length > 5) ul.append(el('li', 'color:#5E6068', 'และอีก ' + (clash.length - 5) + ' รายการ'));
    const row = el('div', 'display:flex;flex-direction:column;gap:8px'), btn = (v: 'both' | 'mine' | 'theirs', t: string, sub: string, main = false) => { const b = el('button', `min-height:48px;padding:8px 16px;border-radius:14px;border:1px solid ${main ? '#18181B' : '#ECECF0'};background:${main ? '#18181B' : '#fff'};color:${main ? '#fff' : '#18181B'};font:inherit;text-align:left;cursor:pointer`) as HTMLButtonElement; b.type = 'button'; b.append(el('strong', 'display:block;font-weight:600', t), el('span', `font-size:12px;color:${main ? '#D4D4D8' : '#5E6068'}`, sub)); b.dataset.how = v; b.onclick = () => { d.close(); d.remove(); done(v); }; return b; };
    const first = btn('both', 'เก็บทั้งสองแบบ', 'ใช้ของล่าสุดในนี้ และแยกร่างของคุณเป็น Workspace ใหม่', true);
    row.append(first, btn('mine', 'ใช้ของฉัน', 'รายการข้างบนจะเป็นแบบที่คุณแก้ ของอีกฝั่งหายไป'), btn('theirs', 'ใช้ของล่าสุด', 'รายการข้างบนจะเป็นแบบของอีกฝั่ง ที่คุณแก้หายไป'));
    d.append(h, el('p', 'margin:0;color:#5E6068', 'รายการที่แก้ไม่ตรงกัน ส่วนอื่นรวมให้แล้ว'), ul, row); d.addEventListener('cancel', (e) => e.preventDefault()); document.body.append(d); d.showModal(); first.focus();
  });
}
