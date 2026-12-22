# 02 · System Architecture (ร่าง)

```mermaid
flowchart LR
  U[ผู้ใช้ · Dashboard / Pool / Structure] --> API[API + Auth]
  API --> BR[Brain · เลือกโมเดล · cache · จอง credits]
  BR --> C[(Claude API)]
  API --> DB[(Postgres + RLS)]
  API --> FS[(ที่เก็บไฟล์เข้ารหัส)]
  W[Workers · Batch · Janitor · ยาม] --> BR
  W --> DB
  REC[Recommendation · SQL + TS ไม่ใช้ LLM] --> DB
  API --> REC
  CC[Claude Code ของลูกค้า · MCP] -. ลิงก์โปรเจ็กต์ .-> API
```

## หลักออกแบบ
1. **AI เสนอ คนอนุมัติ** · Brain คืนเป็น JSON ตาม schema แอปตรวจสิทธิ์ก่อนทำจริง
2. **เงินกับสิทธิ์อยู่ในฐานข้อมูล** · `eco_ai_begin` / `eco_ai_end` เป็น transaction เดียว กดพร้อมกันกี่ครั้งก็ไม่ติดลบ
3. **ของถูกทำก่อน ของแพงทำเมื่อจำเป็น** · กฎและ SQL → Haiku → Sonnet → Opus
4. **ส่งข้อมูลน้อยที่สุด** · ปิดบังเบอร์ อีเมล เลขยาว ก่อนส่ง · ใช้สรุปลูกค้าแทนไฟล์เต็มเมื่อพอ
5. **Workspace แยกขาด** · RLS + key ไฟล์แยก

## เส้นทางงานหลัก: Pool → ผลงาน
1. ผู้ใช้ลากลูกค้า Process และ Agents ลง Pool
2. Recommendation เสนอของที่มักใช้คู่กัน (ไม่เสีย credits)
3. Brain: ถ้ามี `eco_client_brief` ใช้สรุป ไม่มีจึงอ่านไฟล์ (`client_sum` บน Haiku แล้วเก็บสรุป)
4. `pool` / `deliver` บน Sonnet · ส่วนหน้าที่ซ้ำติด cache
5. ผู้ใช้สั่งแก้ → `fix` อ่าน cache เดิม (ภายใน 5 นาที) → ถูกลงมาก
6. ผลลัพธ์และจำนวนรอบแก้เข้า `eco_outcomes_feedback` → ใช้ปรับ Recommendation
