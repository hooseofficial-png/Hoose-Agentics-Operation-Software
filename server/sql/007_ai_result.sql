-- เก็บคำตอบของงานที่ใช้เวลานาน (ประชุมทีม) ให้หน้าเว็บมารับต่อได้แม้เปลี่ยนหน้าหรือเน็ตหลุดระหว่างรอ
alter table eco_ai_calls add column if not exists result jsonb;
