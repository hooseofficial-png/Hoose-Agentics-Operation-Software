# Release Checklist

- [x] P0 = 0 (จากที่ตรวจ)
- [ ] P1 = 0 · แก้ในเครื่องครบ · BUG-013 เจ้าของเลือก Haiku แล้ว รอวัดคุณภาพจริง
- [x] `npm test` 203/203, `npm run e2e` 15/15, TypeScript, build (ในเครื่อง)
- [x] เส้นทางหลักผ่าน API และเบราว์เซอร์ในเครื่อง · ไม่พบข้อมูลข้าม Workspace หรือหัก credits ซ้ำในกรณีที่ทดสอบ
- [x] เจ้าของอนุมัติ "ถังขยะ" ใน Library (BUG-004)
- [ ] Codex ตรวจสาขา
- [ ] push และ CI เขียว (รอโควตา Vercel และคำอนุมัติ)
- [ ] ตัดสินใจเรื่อง PR #41 (ถูกแทนด้วย BUG-001 ในสาขานี้ ไม่ควร merge) และ PR #37
- [ ] ตรวจบน Staging
- [x] ทดสอบ AI จริงผ่าน API ของ Preview (โค้ดเดิม)
- [x] วัดคุณภาพการแก้บน Haiku และเทียบสองระดับบน Preview
- [x] ลองกดจากหน้าจอบน Preview: Chief 6 ตัว → Objective → สลับระดับ → อนุมัติ → ผลเข้า Library
- [ ] ตรวจบน Production
- [ ] ลง migration `027` `028` `029` `030` บน staging แล้ว production ก่อน deploy (`026` อยู่ใน PR #37)
