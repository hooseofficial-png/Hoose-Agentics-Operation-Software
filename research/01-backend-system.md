# 01 · Backend System (ร่าง)

## ส่วนประกอบ
1. **API** (Next.js route handlers ตาม `examples/nextjs`) · ตรวจผู้ใช้จาก session ก่อนทุกคำขอ
2. **Brain** (`server/src/brain.ts`) · ทางเดียวที่เรียก Claude · จอง credits → นับ token → เรียก → หักจริงหรือคืน
3. **Postgres** · บัญชี แพ็กเกจ credits (`001_ai_credits.sql`) + ร่างตารางใหม่ (`002_rnd_draft.sql`)
4. **ที่เก็บไฟล์** · ไฟล์ลูกค้าเข้ารหัส แยกโฟลเดอร์ตาม Workspace · ส่งให้ Claude เฉพาะตอนใช้ ไม่เก็บซ้ำในฐานข้อมูล
5. **Workers** · งานไม่เร่งด่วนผ่าน Batch API (ถูกลง 50%) · Janitor และยามสแกนรอบดึก
6. **ลิงก์ Claude Code** · MCP ของลูกค้า รันในเครื่องลูกค้า ใช้บัญชีและค่าใช้จ่ายของลูกค้าเอง

## ตารางใหม่ในร่าง 002
| ตาราง | เก็บอะไร | ใช้กับ |
|---|---|---|
| `eco_events` | เหตุการณ์ใช้งาน (ปิดบังข้อมูลแล้ว) | Dataset, Recommendation |
| `eco_outcomes_feedback` | ผลงาน → ยอมรับ / แก้กี่รอบ / คำสั่งแก้ | วัดคุณภาพ, Dataset |
| `eco_client_brief` | สรุปลูกค้าแบบสั้น (≈1k token) | ลดการอ่านไฟล์ซ้ำ |
| `eco_sessions` | อุปกรณ์ที่เข้าบัญชี | ยาม: เข้าจากที่อื่น |
| `eco_box_locks` | กล่องที่ยามล็อก | ล็อกชั่วคราว |
| `eco_ws_passcode` | hash ของ Passcode หน้ายาม (argon2id ฝั่ง server) | เข้า Workspace / ปลดล็อก |
| `eco_batch_jobs` | งานรอส่ง Batch API | ประหยัดต้นทุน |
| `eco_rec_pairs` | คะแนนคู่ของที่ใช้ร่วมกัน | Recommendation |

## Endpoint ร่าง
- `POST /api/ai/think` · ทุกงาน AI (มีแล้ว)
- `POST /api/ai/batch` · งานไม่เร่ง เช่น สรุปลูกค้าทั้งโฟลเดอร์ตอนกลางคืน
- `GET /api/recommend?ws=&pool=` · ของที่ควรใส่ Pool ต่อ
- `POST /api/guard/lock` · `DELETE /api/guard/lock/:id` (ต้องผ่าน Passcode)
- `GET /api/guard/report` · สิ่งแปลกปลอม + อุปกรณ์

## ความปลอดภัย
- Row Level Security ทุกตารางตาม `workspace_id` · ไม่มีคำขอไหนข้าม Workspace ได้
- Passcode ยามในต้นแบบใช้ SHA-256 ในเบราว์เซอร์ · ตัวจริงต้อง hash ฝั่ง server ด้วย argon2id และจำกัดการลองผิด (เช่น 5 ครั้ง / 15 นาที) เพราะมีแค่ 10⁶ แบบ
- `ANTHROPIC_API_KEY` อยู่ใน secret store เท่านั้น
