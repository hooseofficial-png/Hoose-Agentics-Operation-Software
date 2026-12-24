# Bug Register · Product Stabilization Phase 01 (24 ธ.ค. 2569)

สาขาในเครื่อง `stabilization/phase-01` จาก `main` `8330c95` · ยังไม่ push ไม่ merge ไม่ deploy
สรุป: P0 = 0 · P1 = 3 (แก้ 2, รอเจ้าของ 1) · P2 = 2 (แก้ 2) · P3 = 6 (แก้ 1, เปิด 5)
"แก้แล้ว" = แก้และทดสอบในเครื่อง ยังไม่ผ่าน CI, staging หรือ production

## BUG-001 · P1 · บัญชีใหม่เปิด Agent ตัวตั้งต้นไม่ได้ · **รอเจ้าของตัดสินใจ**
- Feature: AI Agents / Office · ไฟล์: `design/prototype/Data.dc.html` (หน้า Agents), `scripts/build-proto.mjs` (hook FRESH ปิด BASE ทุกตัว)
- Root cause: หน้า Agents แสดงเฉพาะตัวที่เปิดอยู่และตัวที่นำเข้า แต่ไม่มีปุ่มเปิดตัวตั้งต้น
- Reproduce: สมัครใหม่ → สร้าง Workspace → Agents มี 0 ตัว → Office บอกให้นำเข้าด้วย API key
- Expected: เลือก Agent ภายในได้ (เป้าหมายรุ่นแรกใน TASKS.md) · Actual: ต้องมี key จาก GHOLA
- Fix status: ไม่แก้ในรอบนี้ เพราะเป็นปุ่มใหม่ และเจ้าของเคยสั่งให้หน้า Agents แสดงเฉพาะที่เปิดอยู่ (PR #34) · มี commit ทำไว้แล้ว `c2b88fb` (อยู่ใน PR #41 ไม่อยู่ในสาขานี้)
- Regression test: — · Commit: —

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
- Fix: กล่อง "ถังขยะ" ใน Library ใช้ฟังก์ชันกู้คืนเดิม (เป็นจุดแสดงผลใหม่หนึ่งกล่อง ขอให้เจ้าของดูหน้าตา)
- Test: `truth.test.ts` + ลองในเบราว์เซอร์: เนื้อหา .md ก่อนทิ้งและหลังกู้คืนตรงกันทุกตัวอักษร · Commit `b759aa2`

## BUG-005 · P2 · Overview ค้างเมื่อผลงานมีช่องว่างยาว · แก้แล้ว
- `design/prototype/LiveRow.dc.html` · regex ย้อนรอยแบบทวีคูณ · วัดได้ 243 ms ต่อการ์ด เหลือ 0.02 ms
- Test: `server/test/liverow.test.ts` · Commit `69f22af`

## BUG-006 · P3 · ประวัติผลงานขึ้น "ไม่ทราบคนสั่ง" เมื่อบัญชีไม่ได้ตั้งชื่อ · เปิด
- `server/src/outcomes.ts` `rounds()` ใช้ `eco_users.name` ที่ว่างได้

## BUG-007 · P3 · Webhook ที่มีอักขระ NUL และรหัสแหล่งข้อมูลผิดรูปได้ 500 · แก้แล้ว
- `app/api/hook/[token]/route.ts`, `server/src/billhook.ts`, `app/api/sources/[id]/route.ts`
- Test: `server/e2e/journey.ts` · Commit `9d591a6`

## BUG-008 · P3 · Webhook ทั่วไป (ไม่ใช่บิล) ส่งเหตุการณ์ซ้ำได้สองแถว · เปิด
- `app/api/hook/[token]/route.ts` ไม่มีกุญแจกันซ้ำ · ยืนยันแล้ว: ส่ง `id` เดิมสองครั้งได้ 2 แถว · ไม่กระทบเงิน

## BUG-009 · P3 · หน้า Connect เรียก `/api/admin/ai` แม้ไม่ใช่เจ้าของ (403 ใน console) · เปิด

## BUG-010 · P3 · จอมือถือ: แถบบนกินราว 1/3 ของจอ 320px และกล่องลอยใน Office บังแผนที่ · เปิด
- ไม่มีการล้นแนวนอนที่ 1440, 1280, 768, 390, 320

## BUG-011 · P3 · log ของ production มีคำเตือน `sslmode` ของ `pg` · เปิด
- อ่านจาก Vercel runtime errors 7 วันย้อนหลัง (อ่านอย่างเดียว)
