-- 5 ตารางของ 003 เปิด RLS บน production ด้วยมือแต่ไม่อยู่ในไฟล์ · ฐานใหม่ (staging, CI) จึงไม่ได้เปิด · รันซ้ำได้ · หลัง 003
alter table eco_users enable row level security;
alter table eco_user_sessions enable row level security;
alter table eco_workspaces enable row level security;
alter table eco_members enable row level security;
alter table eco_app_state enable row level security;
