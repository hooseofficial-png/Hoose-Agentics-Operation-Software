-- เปิดเฉพาะอีเมลที่ได้รับเชิญ (เจ้าของสั่ง 25 ธ.ค. 2026) · รันซ้ำได้ ไม่เปลี่ยนค่าที่เจ้าของตั้งไว้แล้ว
-- เริ่มที่ปิด: ฐานใหม่หรือค่าหายต้องไม่กลายเป็นเปิดให้คนนอก
alter table eco_auth_settings add column if not exists private_mode boolean not null default true;

create table if not exists eco_access_invites (
  email text primary key check (email = lower(trim(email)) and length(email) between 5 and 254),
  invited_by uuid references eco_accounts on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists eco_access_invites_by on eco_access_invites (invited_by);
alter table eco_access_invites enable row level security;
