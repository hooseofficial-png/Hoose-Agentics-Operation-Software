# Release Checklist

- [x] P0 = 0 (จากที่ตรวจ)
- [x] P1 = 0
- [x] `npm test` 203/203, `npm run e2e` 15/15, TypeScript, build (ในเครื่อง)
- [x] เส้นทางหลักผ่าน API และเบราว์เซอร์ในเครื่อง · ไม่พบข้อมูลข้าม Workspace หรือหัก credits ซ้ำในกรณีที่ทดสอบ
- [x] เจ้าของอนุมัติ "ถังขยะ" ใน Library (BUG-004)
- [ ] Codex ตรวจสาขา
- [x] push และ CI เขียว (PR #41)
- [ ] ตัดสินใจเรื่อง PR #37 (PR #41 รวมแล้ว)
- [x] ตรวจบน Staging
- [x] ทดสอบ AI จริงผ่าน API ของ Preview (โค้ดเดิม)
- [x] วัดคุณภาพการแก้บน Haiku และเทียบสองระดับบน Preview
- [x] ลองกดจากหน้าจอบน Preview: Chief 6 ตัว → Objective → สลับระดับ → อนุมัติ → ผลเข้า Library
- [ ] ตรวจบน Production หลังล็อกอิน (ส่วนก่อนล็อกอินและ runtime errors ตรวจแล้ว · มีงาน Office จริงสำเร็จหลัง deploy)
- [x] ลง migration `027` `028` `029` `030` บน staging และ production ก่อน deploy
- [ ] ลง migration `026` บน production ก่อน deploy PR #37
- [x] ลง migration `031` บน production ก่อน deploy PR #43
