-- รันห้องแบบคิดลึก: งานยากใช้ Opus ในราคาที่สูงกว่า (เจ้าของสั่ง 24 ธ.ค. 2026) · หน้าจอแสดงราคาก่อนอนุมัติเสมอ
-- ต้นทุนสูงสุดผ่านคิวครึ่งราคา: (24000 × 5 + 8000 × 20) ÷ 1e6 ÷ 2 = $0.14 ต่อ 35 credits = $0.004 ต่อ credit
insert into eco_ai_actions (id, credits, needs_create, max_in, max_out) values ('run_pro', 35, false, 24000, 8000)
  on conflict (id) do update set credits = excluded.credits, needs_create = excluded.needs_create, max_in = excluded.max_in, max_out = excluded.max_out;
