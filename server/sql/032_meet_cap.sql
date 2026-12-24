-- ประชุมกับ Claude จริงถูกตัดกลางคำตอบที่เพดาน 2,500 สองครั้งติดกันบน production (25 ธ.ค. 2026 · ขาเข้า 3,316)
-- ต้นทุนสูงสุด (12000 × 0.125 + 6000 × 0.5) ÷ 1e6 = $0.0045 ÷ 2 credits = $0.00225 ต่อ credit
update eco_ai_actions set max_out = 6000 where id = 'meet';
