# หลังบ้าน AI

**ทุกอย่างที่ต้อง "คิด" ใช้ Claude เป็นหลัก** กฎในโค้ดใช้เฉพาะเรื่องที่ต้องแน่นอน: สิทธิ์ เงิน credits การอนุมัติ และการเปิดหน้า

```
หน้าเว็บ → route ของเรา (ล็อกอิน + สิทธิ์ Workspace) → brain.ts
  1 ปิดบังเบอร์ อีเมล เลขยาว
  2 ตรวจแพ็กเกจ หัก credits จองงบ (ครั้งเดียวในฐานข้อมูล กดพร้อมกันก็ไม่เกิน)
  3 นับ token ก่อน (ฟรี) → เรียก Claude → ได้ JSON ตามโครงที่กำหนด
  4 สำเร็จ = เก็บค่าจริง · ไม่สำเร็จ = คืน credits
→ แอปตรวจสิทธิ์ → ขออนุมัติ → ลงมือ
```

| ในแอป | action |
|---|---|
| แชตผู้ช่วยกลาง แถบสั่งงาน และคำถามต่อของ Janitor | `ask` |
| ลองคิดตาม Process | `think` |
| สร้าง Agent ใน Sandbox | `create` |
| Presentation สัญญา เอกสาร Workflow จาก Pool | `deliver` · มีไฟล์ REF ใช้ `deliver_ref` |
| "แก้ใหม่" ใน Delivered outcome | `fix` ตอบเฉพาะหัวข้อที่เปลี่ยน · เพิ่มแหล่ง = `deliver_ref` อีกรอบ |
| ปรับ Agent | `refine` |
| ทีมประชุม และรายงาน Chief | `team` |

ในต้นแบบทั้งหมดนี้ยังตอบด้วยกฎและการสุ่ม ต้องแทนด้วยการเรียก route เมื่อย้ายเข้าแอปจริง

## ต่อให้ใช้ได้จริง
1. เจ้าของสร้าง API key ใน Claude Console และตั้งเพดานใช้จ่ายที่นั่นด้วย
2. ใส่ `ANTHROPIC_API_KEY` และ `DATABASE_URL` ใน Environment ของ server เอง ห้ามส่งในแชตหรือ Git
3. รัน `server/sql/001_ai_credits.sql`
4. ตั้งบัญชีเจ้าของ: `insert into eco_accounts (id, plan) values ('<user id>', 'owner');`
5. เปิด: `update eco_ai_settings set enabled = true, month_cap_usd = 50;`
6. **`npm run check`** ตรวจ key เห็นโมเดลครบ และเรียก Claude จริง 1 ครั้ง (ไม่ถึง $0.01) ผ่านแล้วจึงถือว่าเชื่อมได้
7. หน้าตั้งค่าเรียก `/api/brain/health` เพื่อแสดง เชื่อมแล้ว / ยังไม่เชื่อม

## ทดสอบแล้ว / ยัง
- แล้ว: 12 เทสต์กับ Postgres จริงและ Claude จำลอง (แพ็กเกจ หัก/คืน credits กดพร้อมกัน 20 ครั้ง ส่งซ้ำ หมดอายุ งบรวม)
- **ความลับ:** ข้อความและโน้ตถูกปิดบังเลขก่อนส่ง แต่ **PDF ส่งทั้งไฟล์ ปิดบังข้างในไม่ได้** แอปต้องเตือนและให้ผู้ใช้กดยืนยันก่อนส่งครั้งแรก
- **ยัง:** เรียก Claude ด้วย key จริง · ส่ง PDF คู่กับ Structured outputs กับ API จริง · คุณภาพคำตอบภาษาไทย · route ในแอปจริง
- เปลี่ยน `max_in`, `max_out` หรือ credits ในตาราง ต้องรันเทสต์ต้นทุนใหม่

อ้างอิง (ตรวจ 22 ธ.ค. 2026): [ราคา](https://platform.claude.com/docs/en/about-claude/pricing) · [เวอร์ชัน API](https://platform.claude.com/docs/en/api/versioning) · [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)

## อัปเดต 22 ธ.ค. 2026 (ดู research/05 และ 07)
- งานอ่านและสกัดข้อมูล `ask` `act` `train` `client_sum` ใช้ Haiku 5.5 · งานคิดและสร้างใช้ Sonnet 5.5 · บัญชีเจ้าของใช้ Opus 5.5
- Prompt caching: กฎ → งานนี้ → `<context>` → ไฟล์ REF → คำขอ · ติด `cache_control` ท้ายส่วนที่ซ้ำ
- คิดเงินตาม usage จริงรวม cache (`cache_creation_input_tokens`, `cache_read_input_tokens`) · จองงบด้วยราคาเขียน cache เพื่อไม่ให้เกินเพดาน
- งานใหม่: `agent` `train` `client_sum` `pool` `act` · เทสต์ 18/18
