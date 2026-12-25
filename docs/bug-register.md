# Bug Register · Product Stabilization Phase 01 (24 ธ.ค. 2569)

Phase 01 (BUG-001 ถึง 016) ขึ้น production แล้ว 24 ธ.ค. ทาง PR #41 (migration 027-030 ลงแล้ว) · BUG-006, 008, 009, 010 ขึ้นแล้วทาง PR #43 (migration 031 ลงแล้ว)
สรุป: P0 = 0 · P1 = 7 แก้แล้วทั้งหมด · P2 = 3 (เปิด 1: BUG-014) · P3 = 6 แก้แล้วทั้งหมด

## BUG-001 · P1 · บัญชีใหม่เปิด Agent ตัวตั้งต้นไม่ได้ · แก้แล้ว
- Feature: AI Agents / Office · `design/prototype/*.dc.html` (`CHIEFS`), `scripts/build-proto.mjs` (FRESH)
- Root cause: Agent ตั้งต้นปิดทุกตัวและไม่มีปุ่มเปิด · Reproduce: สมัครใหม่ → Agents มี 0 ตัว → Office รันไม่ได้
- Fix: เจ้าของสั่ง 24 ธ.ค. ให้มีระดับ Chief ไม่เกิน 6 ตัว: CEO COO CFO CMO CTO CHRO เปิดให้ทุก Workspace ปิดเปิดเองได้
- Test: `truth.test.ts` + บัญชีใหม่ในเบราว์เซอร์จนได้ผลงานใน Library (AI จำลอง) · Commit `f76b40b`

## BUG-002 · P2 · หน้าบัญชีมีปุ่ม "ดูในมุมของ" แพ็กเกจอื่น · แก้แล้ว
- Feature: Account · `design/prototype/Account.dc.html`
- Root cause: ปุ่มจากต้นแบบเขียนทับแพ็กเกจในเบราว์เซอร์ หน้าจอจึงแสดงแพ็กเกจและ credits ที่ไม่จริงจนกว่าจะโหลดใหม่ (server ยังคิดเงินถูก)
- Reproduce: บัญชี Plus → ตั้งค่าบัญชี → กด "เจ้าของ" · Expected: ไม่มีปุ่มนี้ในบัญชีจริง · Actual: เปลี่ยนเป็นมุมมองไม่จำกัด
- Fix: ซ่อนเมื่อ `acct().real` · Test: `server/test/truth.test.ts` (ตรวจซอร์ส) · Commit `218e7e3`

## BUG-003 · P1 · Overview แสดง "Agents 0/23" · แก้แล้ว
- Feature: Overview · `design/prototype/Main.dc.html` (kpis)
- Root cause: ตัวหารนับ Agent ตั้งต้นที่ผู้ใช้มองไม่เห็นและเปิดไม่ได้
- Expected: ตัวเลขตรงกับหน้า Agents · Actual: 0/23
- Fix: แสดงจำนวนที่ใช้งานอยู่อย่างเดียว · Test: `truth.test.ts` (ตรวจซอร์ส) · Commit `218e7e3`

## BUG-004 · P1 · ของที่ทิ้งจาก Library กู้คืนไม่ได้เมื่อ Janitor ปิด (ค่าเริ่มต้น) · แก้แล้ว
- Feature: Library · `design/prototype/Library.dc.html`
- Root cause: ปุ่มกู้คืนอยู่ใน Janitor เท่านั้น
- Reproduce: Library → ทิ้งลงถัง → ไม่มีทางเอากลับ · Expected: กู้คืนได้ · Actual: ไม่มีทางเข้า
- Fix: กล่อง "ถังขยะ" ใน Library ใช้ฟังก์ชันกู้คืนเดิม (เป็นจุดแสดงผลใหม่หนึ่งกล่อง เจ้าของอนุมัติให้มี 24 ธ.ค.)
- Test: `truth.test.ts` + ลองในเบราว์เซอร์: เนื้อหา .md ก่อนทิ้งและหลังกู้คืนตรงกันทุกตัวอักษร · Commit `b759aa2`

## BUG-005 · P2 · Overview ค้างเมื่อผลงานมีช่องว่างยาว · แก้แล้ว
- `design/prototype/LiveRow.dc.html` · regex ย้อนรอยแบบทวีคูณ · วัดได้ 243 ms ต่อการ์ด เหลือ 0.02 ms
- Test: `server/test/liverow.test.ts` · Commit `69f22af`

## BUG-006 · P3 · ประวัติผลงานขึ้น "ไม่ทราบคนสั่ง" เมื่อบัญชีไม่ได้ตั้งชื่อ · แก้แล้ว
- `server/src/outcomes.ts` `rounds()` บอกว่าเป็นรอบของผู้ดูเองหรือของสมาชิก · หน้าจอแสดง "คุณ" หรือ "สมาชิกที่ยังไม่ตั้งชื่อ" · ไม่ส่งรหัสบัญชีออกไป
- Test: `outcomes.test.ts`

## BUG-007 · P3 · Webhook ที่มีอักขระ NUL และรหัสแหล่งข้อมูลผิดรูปได้ 500 · แก้แล้ว
- `app/api/hook/[token]/route.ts`, `server/src/billhook.ts`, `app/api/sources/[id]/route.ts`
- Test: `server/e2e/journey.ts` · Commit `9d591a6`

## BUG-008 · P3 · Webhook ทั่วไป (ไม่ใช่บิล) ส่งเหตุการณ์ซ้ำได้สองแถว · แก้แล้ว
- `server/src/hookkey.ts`, `app/api/hook/[token]/route.ts`, `031_hook_once.sql` (ต้องลงก่อน deploy) · ใช้รหัสเหตุการณ์จาก header, LINE, Stripe หรือ `id` + เนื้อหาเดิม
- ผู้ส่งที่ไม่บอกรหัสยังเก็บทุกครั้ง เพราะข้อความเหมือนกันอาจเป็นคนละเหตุการณ์
- Test: `hookkey.test.ts`, `server/e2e/journey.ts` (ส่งพร้อมกันสองครั้งได้แถวเดียว)

## BUG-009 · P3 · หน้า Connect เรียก `/api/admin/ai` แม้ไม่ใช่เจ้าของ (403 ใน console) · แก้แล้ว
- `/api/oauth` บอกว่าเป็นเจ้าของหรือไม่ หน้าจอจึงไม่เรียกเส้นทางของเจ้าของ · สิทธิ์ที่ server เหมือนเดิม · Test: `truth.test.ts` + เบราว์เซอร์ 4 ขนาดจอ ไม่มี 403

## BUG-010 · P3 · จอมือถือ: แถบบนกินราว 1/3 ของจอ 320px และกล่องลอยใน Office บังแผนที่ · แก้แล้ว
- แถบบนเหลือ 160px (เดิมราว 220px ที่ 320) · กล่อง "สถานะตอนนี้" ย่อไว้บนมือถือ กด "ดูทั้งหมด" เพื่อขยาย · หน้าต่างแชร์ไม่หลุดขอบจอ · จอใหญ่เหมือนเดิม
- Test: เบราว์เซอร์ 1280, 768, 390, 320 ไม่ล้นแนวนอน ไม่มี error

## BUG-011 · P3 · log ของ production มีคำเตือน `sslmode` ของ `pg` · ปิดแล้ว
- `lib/db.ts` ระบุ `verify-full` แล้ว · Vercel runtime errors 7 วัน: เจอครั้งสุดท้าย 22 ธ.ค. 12:27 UTC

## BUG-012 · P1 · วางโครงงานของห้องล้มเหลวเป็นครั้งคราว "คำตอบยาวเกิน" · แก้แล้ว
- Feature: Office · `eco_ai_actions.brief` · พบจาก Claude จริงเท่านั้น (mock ไม่เห็น)
- Root cause: เพดานคำตอบ 900 token แต่ใช้จริงถึง 1,078 · Actual: ถูกตัด 3 ใน 10 ครั้ง (คืน credits ถูกต้อง)
- Fix: `027_brief_cap.sql` เพดาน 2,500 · วัดซ้ำกับ Claude จริง 10/10 สำเร็จ (ห้องละ 2-6 Agents)
- Test: `brain.test.ts` (ล้มเมื่อถอด migration) · Commit `b6a21e9`

## BUG-013 · P1 · แก้ผลงานที่ได้จาก Office ไม่ได้ · แก้ในเครื่อง · เจ้าของเลือก Haiku 24 ธ.ค.
- Feature: Library / Sandbox (แก้ใหม่) · `eco_ai_actions.fix`, `pickModel` · พบจาก Claude จริงเท่านั้น
- Root cause: รับเข้า 4,000 ตอบออก 1,000 token แต่ไฟล์จาก Office ต้องใช้ราว 5,000 / 3,600
- ผลต่อผู้ใช้ตอนนี้: Sandbox ปิดอยู่ จึงเจอเฉพาะเมื่อสั่งผู้ช่วยกลางให้แก้ผลงานแล้วกดอนุมัติ
- Actual: ไฟล์ Office 2/2 ได้ `too_long` · สั่งแก้ทั้ง 6 หัวข้อ 4/4 ได้ `cut` (คืน credits)
- Fix: `028_fix_cap.sql` (24,000 / 8,000) + `fix` ใช้ Haiku เพื่อไม่เกิน $0.004 ต่อ credit · เจ้าของยังได้ Opus
- เจ้าของเลือก Haiku 24 ธ.ค. · วัดซ้ำบน Preview หลังแก้ BUG-015: 14/14 ถูกจุด
- ก่อนหน้านั้น: Sonnet กับเพดานใหญ่ แก้ได้ 3/3 และไฟล์ Office เปลี่ยนเฉพาะบรรทัดที่สั่ง แต่ต้นทุนถึง $0.045 ต่อ 5 credits
- Test: `brain.test.ts` (ล้มเมื่อถอด migration) · Commit `f225642`

## BUG-014 · P2 · งานสร้างที่ยาวใกล้ชนเพดานคำตอบ · เปิด
- สัญญา 12 ข้อและสไลด์ 10 หน้า สำเร็จ 3/3 แต่ใช้ถึง 2,247 จาก 2,500 token งานที่ยาวกว่านี้มีโอกาสถูกตัด · 10 credits ชนเพดานต้นทุนพอดี จึงเพิ่มไม่ได้ถ้าไม่ปรับราคา

## BUG-015 · P1 · แก้ผลงานยาวแล้วเนื้อหาส่วนอื่นหาย · แก้แล้ว
- Feature: แก้ผลงาน · `server/src/split.ts`, `app/api/ai/route.ts` · พบจาก Haiku จริงบน Preview ก่อนขึ้น production
- Root cause: ให้ AI เขียนทั้งไฟล์ซ้ำ จึงย่อส่วนที่ไม่เปลี่ยนเป็น "(คงเดิม)" · Actual: 1 ใน 5 ครั้งเนื้อหาหาย และอีก 1 ครั้งแถวใหม่ไปอยู่นอกตาราง
- Fix: ส่งและแก้ทีละหัวข้อ `##` แล้ว server รวมกลับ · คำตอบที่ยังย่อถูกปฏิเสธและคืน credits
- Test: `split.test.ts`, `brain.test.ts` · วัดซ้ำกับ AI จริง 14/14 ไม่มีเนื้อหาหาย และเร็วขึ้น (ส่วนใหญ่ 3-4 วินาที จากราว 11)

## BUG-016 · P1 · รันห้องที่มีโจทย์ตัวเลขถูกตัด · แก้แล้ว
- Feature: Office · `eco_ai_actions.run` · Actual: โจทย์กลยุทธ์พร้อมตัวเลขถูกตัดที่ 6,000 token (คืน credits)
- Fix: `030_run_caps.sql` ย้ายงบจากขาเข้ามาขาออก (16,000 / 8,000) ราคาเท่าเดิม · วางโครงเพิ่มเป็น 5,000
- Test: `brain.test.ts` (เพดานต้นทุน) · วัดซ้ำโจทย์เดิมกับ AI จริง 3/3 สำเร็จ (ราว 145 วินาที)

# Phase 2 · เส้นทางหลักบนหน้าจอ (24 ธ.ค. 2569)
พบด้วย `npm run e2e:browser` (Chromium, Claude จำลอง, Postgres ในเครื่อง) · แก้แล้วในสาขา `claude/project-thread-tyhb01` ยังไม่ขึ้น production

## BUG-017 · P1 · กดค้างบน iPhone และ iPad เปิดเมนูไม่ได้ · แก้แล้วในสาขา
- Feature: Office, โครงสร้าง, Library · `app/x/press.ts` (ใหม่), `app/x/Proto.tsx`
- Root cause: ทุกเมนูฟัง `contextmenu` อย่างเดียว ซึ่ง Safari บน iOS ไม่ส่งเมื่อกดค้าง · ผล: ซ่อนหรือลบกล่อง และเปลี่ยนชื่อหรือลบโฟลเดอร์จากเมนูบน iPhone ไม่ได้
- Fix: กดค้าง 550 ms ส่ง `contextmenu` ให้เมนูเดิม · ลาก สองนิ้ว และแตะสั้นไม่เปิด · ยกนิ้วไม่นับเป็นการกดเมนู
- Test: `server/e2e/browser/office.test.ts` ปิด `contextmenu` ของเบราว์เซอร์เพื่อเลียนแบบ iOS · **ยังไม่ได้ลองบน iPhone จริง**

## BUG-018 · P2 · เมนูคลิกขวาของโฟลเดอร์ใน Library เปิดผิดที่ และหลุดนอกจอบนมือถือ · แก้แล้วในสาขา
- `design/prototype/*.dc.html` · Root cause: `pg-rise ... both` ทิ้ง transform ไว้ที่กล่องแม่ ทำให้ `position:fixed` นับจากกล่องแทนจอ และการ focus เมนูเลื่อนหน้าจนเมนูปิดเอง
- Fix: `backwards` + `preventScroll` · Test: `truth.test.ts` และชุดเบราว์เซอร์ (วัดตำแหน่งเมนู)

## BUG-019 · P2 · สองเครื่องถูกถามว่าแก้ชนกัน ทั้งที่แก้คนละเรื่อง · แก้แล้วในสาขา
- `lib/merge.ts` · Root cause: กล่องทั้งผังนับเป็นชิ้นเดียว และค่าตั้งต้นของ Workspace ใหม่นับเป็นการแก้ · Reproduce: Workspace ใหม่ เปิดสองเครื่อง เครื่องแรกเพิ่มกล่อง เครื่องที่สองเพิ่มโฟลเดอร์
- Fix: รวมทีละกล่องและทีละเส้น กล่องเดียวกันแก้ไม่ตรงกันยังถาม · เส้นที่ชี้ไปกล่องที่ถูกลบถูกเอาออก · Test: `state.test.ts` และชุดเบราว์เซอร์

## BUG-020 · P1 · ประชุมใน Office ไม่สำเร็จ "คำตอบยาวเกิน" และกดลองใหม่ก็ไม่ผ่าน · แก้แล้วในสาขา
- Root cause: `eco_ai_actions.meet.max_out` = 2,500 ตั้งไว้ก่อนวัดกับ Claude จริง · คำตอบปกติใช้ 1,400–2,300 จึงเหลือที่เผื่อน้อย · production ถูกตัดที่ 2,500 สองครั้งติดกัน (25 ธ.ค. 01:09 เวลาไทย) credits คืนครบ
- Fix: `server/sql/032_meet_cap.sql` เพิ่มเป็น 6,000 · ต้นทุนสูงสุด $0.00225 ต่อ credit ราคายังเป็น 2 credits
- Test: `brain.test.ts` · Claude จริงบน staging หัวข้อเดียวกัน 18/18 สำเร็จ (2, 8 และ 12 ฝ่าย) ใช้สูงสุด 2,320 tokens 20 วินาที · **ยังไม่ได้ทำซ้ำด้วยข้อมูลห้องจริงของ production**
