-- ไฟล์จริงของ Workspace (เข้ารหัสก่อนเก็บ) และ Passcode ยามที่ตรวจที่ server
create table if not exists eco_files (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references eco_accounts on delete cascade,   -- เจ้าของ Workspace (พื้นที่นับที่คนนี้)
  space_id text not null check (space_id ~ '^[A-Za-z0-9_-]{1,40}$'),
  uploaded_by uuid references eco_accounts on delete set null,
  name text not null check (length(trim(name)) between 1 and 120),
  kind text not null check (kind in ('pdf','text')),
  size int not null check (size between 1 and 4194304),                  -- ขนาดก่อนเข้ารหัส
  body bytea not null,                                                   -- AES-256-GCM: iv(12) + tag(16) + ข้อมูล
  created_at timestamptz not null default now()
);
-- ไม่บีบอัดซ้ำ: ข้อมูลที่เข้ารหัสแล้วบีบไม่ลง
alter table eco_files alter column body set storage external;
create index if not exists eco_files_space on eco_files (account_id, space_id, created_at desc);
create index if not exists eco_files_by on eco_files (uploaded_by);
alter table eco_files enable row level security;

create table if not exists eco_guard_pins (
  owner_id uuid not null references eco_accounts on delete cascade,
  space_id text not null check (space_id ~ '^[A-Za-z0-9_-]{1,40}$'),
  hash text not null check (hash ~ '^(scrypt|sha256)[$]'),              -- sha256 = รหัสเดิมจากเบราว์เซอร์ เปลี่ยนเป็น scrypt เมื่อใส่ถูกครั้งแรก
  entry boolean not null default false,                                  -- ถามรหัสก่อนเข้า Workspace
  fails int not null default 0 check (fails >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now(),
  primary key (owner_id, space_id)
);
alter table eco_guard_pins enable row level security;
