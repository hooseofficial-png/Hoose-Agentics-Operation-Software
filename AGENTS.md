# แนวทางทำงานสำหรับ Codex และ Claude

อ่าน [คิวงาน](TASKS.md), [เกณฑ์ตรวจรับ](docs/07-roadmap.md), [คู่มือโครงการ](CLAUDE.md) และ [ขั้นตอนส่งงาน](CONTRIBUTING.md) ก่อนแก้โค้ด

## คำสั่งล่าสุดจากเจ้าของ — 23 ธ.ค. 2569: QUARK FIRST / GHOLA ON HOLD

คำสั่งนี้มีผลเหนือคิวและลำดับความสำคัญเดิมใน TASKS.md, docs/07-roadmap.md, CLAUDE.md และ GHOLA handoff หากขัดกัน ให้ใช้คำสั่งนี้

**Claude: ดำเนินการพัฒนา QUARK ต่อทันทีจาก main ล่าสุด ไม่เริ่ม GHOLA**. QUARK คือแอปหลักสำหรับจัดการ Workspace, Office และ AI Agents ภายใน ส่วน GHOLA คือแอปเสริมสำหรับพัฒนา Agents ในอนาคต ไม่ใช่ prerequisite ของ QUARK รุ่นแรก

### ลำดับงานและเกณฑ์รับ
| ลำดับ | งาน | เกณฑ์ผ่าน |
|---|---|---|
| P0 | ตรวจ main, branches, PR และ CI ล่าสุด; QA-01/Q-01/Q-02/Q-03 | ยืนยันสถานะจริง, สิทธิ์ Workspace, ไม่เขียนทับ, login และเครดิตครั้งเดียว |
| P0 | QUARK standalone | ตรวจ app/api/ai/route.ts และ brainFor; เอาการพึ่งพา GHOLA ออกจากเส้นทางหลักอย่างปลอดภัย โดยรักษา Agent ภายในและข้อมูลเดิม; ไม่เรียกฐานหรือโมดูล GHOLA |
| P0 | O-01/O-02/A-01 Office + AI | ตรวจ PR #2 และ migration 012/014 ตาม schema จริง; ทดสอบ brief → approve → run → status → outcome ด้วย Claude จริงใน staging ที่ได้รับอนุญาต; ป้องกันสมาชิกต่างคนอนุมัติงานเดียวกันซ้ำด้วย atomic reservation/idempotency; ทดสอบ cancel, timeout, retry, refund, refresh |
| P1 | Office UI / Mouse | ตรวจ PR #9 และงานล่าสุด; เมาส์ WASD ลูกศร touch zoom การเดินเมื่อ FPS ต่ำ และเลือก Agent โดยไม่สั่งงานเอง; ตรวจผู้ช่วย Mouse แยกจาก navigation หากมี |
| P1 | Intelligence / Sandbox | ตรวจ model routing, context, memory, planning, team meeting; แยกการสร้างผลงานจากการรันโค้ดจริง; หากมี runtime ให้จำกัดสิทธิ์ เวลา ทรัพยากร network และต้องอนุมัติการกระทำเสี่ยง |
| P1 | F-01 Library | แสดง Markdown อย่างปลอดภัย บันทึกรุ่น เปิดงานเดิม ส่งออกไฟล์จริง และตรวจสิทธิ์ |
| P1 | C-01 Connect | GitHub OAuth read-only ก่อน; ทดสอบ revoke, retry, webhook signature, event deduplication และ workspace mapping |
| P1 | R-01 | E2E desktop/mobile, cross-account, disconnect, recovery, rollback, latency และต้นทุน |
| P2 | M-01/B-01 | MCP read-first พร้อม approval; payment sandbox และ reconciliation ก่อนรับเงินจริง |
| HOLD | G-01/G-02/Q-04 และ GHOLA integration | ไม่เริ่มจนเจ้าของอนุมัติหลัง QUARK พร้อมใช้งานเอง |

### วิธีดำเนินงาน
- เริ่มจากตรวจ SHA ล่าสุดและงานที่ทีมกำลังแก้ ไม่ใช้ baseline เก่าเป็นสถานะปัจจุบัน; PR #2/#6/#7 เคย merge แล้ว และ #9 เคยเปิด ณ รอบตรวจ ให้ยืนยันใหม่ก่อนทำงาน
- อัปเดต TASKS.md และ docs/07-roadmap.md ให้สอดคล้องกับ QUARK FIRST ใน PR ถัดไป แยก merged, CI passed, staging verified, production verified; ห้ามถือว่า merge คือ deploy
- พัก PR #1/#4/#5/#8 และงาน GHOLA อื่น ไม่ merge, ไม่ migrate, ไม่ deploy GHOLA, ไม่ลบโค้ดหรือข้อมูลเดิมโดยพลการ; การแก้ boundary ฝั่ง QUARK ทำได้โดยไม่พัฒนา GHOLA
- รักษา UI/design system เดิม; ไม่ทำ mock ให้ดูเหมือนผลจริง; ไม่ใช้ฐาน production รัน test; ไม่เผย secret หรือข้อมูลลูกค้า
- ส่ง PR ขนาดเล็กพร้อม test, build, SHA, ไฟล์/บรรทัด, migration, known issues และ rollback; ให้ผู้ตรวจอิสระตรวจรับก่อน merge; production cutover ต้องได้รับอนุมัติ
- เป้าหมายรุ่นแรก: สมัคร → Workspace → Office → เลือก Agent ภายใน → Objective → อนุมัติ → ทำงานจริง → ติดตาม → Library → เปิดผลเดิมได้ โดยไม่พึ่ง GHOLA และไม่สูญข้อมูลหรือคิดเครดิตซ้ำ

## ขอบเขตของผลิตภัณฑ์ (ข้อกำหนดระยะอนาคตสำหรับ GHOLA)

ข้อกำหนดล่าสุดของเจ้าของมีผลเหนือคำอธิบายระบบเดิมที่ใช้ฐานร่วมกัน QUARK และ GHOLA ต้องใช้คนละฐาน แยกบัญชี session สิทธิ์ และเครดิต การติดต่อข้ามแอปทำได้เฉพาะผ่าน API ที่เผยแพร่จาก Agent เท่านั้น ห้ามสร้างการอ่านตารางหรือเรียกโมดูลภายในข้ามแอปเพิ่ม ดู [คู่มือการแยกฐานใน PR #1](https://github.com/hooseofficial-png/Hoose-Agentics-Operation-Software/pull/1)

## ขั้นตอนส่งต่องาน

- ตรวจ main ล่าสุด สาขาที่ทำอยู่ และงานค้างก่อนแก้ ระบุ ID งานใน PR แตก feat/ หรือ fix/ กำหนดผู้เขียนหลักต่อไฟล์เพื่อป้องกันงานทับกัน
- เก็บ UI ตาม design system เดิม ใช้ API และข้อมูลจริงใน production ตัวจำลองให้อยู่ใน server/test เท่านั้น ห้ามนำข้อมูลส่วนตัวหรือค่า secret ลง repo
- รัน npm test บนฐานทิ้งได้ในเครื่องเท่านั้น เพราะชุดทดสอบมีการล้าง schema จากนั้นรัน npm run build ระบุสิ่งที่ไม่ได้ทดสอบจริง
- อัปเดต TASKS.md ใน PR เดียวกับงานที่เปลี่ยนสถานะ ให้ผู้ตรวจทวน diff และทดสอบซ้ำอย่างน้อยหนึ่งคนก่อนรวม ไม่เปลี่ยน production จากงานเอกสาร

## รูปแบบรายงาน PR

ระบุ ID งาน ผู้เขียน ผู้ตรวจ และ SHA แล้วรายงานไฟล์ที่เปลี่ยน ฐานข้อมูลและ migration ที่รันจริง API และรหัสตอบกลับ ผลทดสอบ ผล build ปัญหาคงเหลือและวิธีย้อนกลับ
