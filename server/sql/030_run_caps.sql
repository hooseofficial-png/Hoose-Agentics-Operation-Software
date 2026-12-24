-- วัดกับ Claude จริง 24 ธ.ค. 2026: โจทย์ที่มีตัวเลขทำให้ run ถูกตัดที่ 6,000 และ brief ใช้ถึง 1,727 · ขาเข้าจริงของ run ไม่ถึง 3,000 จึงย้ายงบจากขาเข้ามาขาออก
-- ต้นทุนสูงสุดต่อ credit ยังไม่เกิน $0.004: brief 0.00325 ÷ 1 · run 0.06 ÷ 15 · run_pro 0.14 ÷ 35
update eco_ai_actions set max_out = 5000 where id = 'brief';
update eco_ai_actions set max_in = 16000, max_out = 8000 where id = 'run';
update eco_ai_actions set max_in = 16000, max_out = 10000 where id = 'run_pro';
