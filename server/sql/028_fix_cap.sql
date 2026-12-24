-- ผลงานจาก Office หนึ่งไฟล์ยาวราว 3,000-3,600 token แต่ fix รับเข้า 4,000 ตอบออก 1,000 จึงแก้ไม่ได้เลย (too_long หรือ cut)
-- ใช้คู่กับ pickModel ที่ให้ fix เป็น Haiku · ต้นทุนสูงสุด (24000 × 0.125 + 8000 × 0.5) ÷ 1e6 = $0.007 ต่อ 5 credits
update eco_ai_actions set max_in = 24000, max_out = 8000 where id = 'fix';
