-- คำตอบตอนเริ่มใช้งาน: ตำแหน่ง ด้านงาน ขนาดบริษัท และรูปโปรไฟล์ · คนละแถวต่อผู้ใช้ · รันซ้ำได้ · หลัง 003
create table if not exists eco_profiles (
  user_id uuid primary key references eco_users on delete cascade,
  title text not null default '' check (length(title) <= 60),
  jobs text[] not null default '{}' check (cardinality(jobs) <= 10),
  job_other text not null default '' check (length(job_other) <= 60),
  company_size text check (company_size in ('1', '2-10', '11-50', '51-200', '201-1000', '1000+')),
  avatar text check (length(avatar) <= 60000),
  updated_at timestamptz not null default now()
);
alter table eco_profiles enable row level security;
