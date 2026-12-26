-- กุญแจเจ้าของ (เจ้าของสั่ง 26 ธ.ค. 2026): คำสั่งเจ้าของต้องยืนยันด้วย passkey ที่กุญแจแม่เซ็นรับรอง · รันซ้ำได้
-- เก็บเฉพาะกุญแจสาธารณะและลายเซ็น ห้ามเก็บรหัสลับ รหัสกู้คืน หรือกุญแจแม่ในฐานนี้
-- ใช้ได้เมื่อ add_sig ตรงกับกุญแจแม่ใน OWNER_ROOT_KEY เท่านั้น (ตรวจทุกครั้งที่ใช้) แก้แถวในฐานอย่างเดียวจึงเพิ่มกุญแจไม่ได้
create table if not exists eco_owner_keys (
  id uuid primary key,
  account_id uuid not null references eco_accounts on delete cascade,
  host text not null check (length(host) between 1 and 255),
  name text not null check (length(name) between 1 and 60),
  cred_id text not null unique check (length(cred_id) between 16 and 1400),
  spki text not null check (length(spki) between 40 and 1200),
  uses bigint not null default 0,          -- ตัวนับของอุปกรณ์ (0 = อุปกรณ์ไม่นับ)
  add_text text not null,                  -- ใบขอเพิ่มที่กุญแจแม่เซ็น
  add_sig text,
  off_text text,                           -- ใบขอถอน
  off_sig text,
  created_at timestamptz not null default now(),
  active_at timestamptz,
  used_at timestamptz,
  revoked_at timestamptz,
  check ((active_at is null) = (add_sig is null)),
  check ((revoked_at is null) = (off_sig is null))
);
create index if not exists eco_owner_keys_account on eco_owner_keys (account_id, host);

-- ใบคำสั่งใช้ครั้งเดียว หมดอายุใน 2 นาที · digest ผูกกับคำสั่งและข้อมูลที่จะเปลี่ยน
create table if not exists eco_owner_asks (
  id uuid primary key,
  account_id uuid not null references eco_accounts on delete cascade,
  kind text not null check (kind in ('add', 'do')),
  digest text not null check (length(digest) = 43),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index if not exists eco_owner_asks_account on eco_owner_asks (account_id);

-- ประวัติการใช้กุญแจ · ไม่เก็บเนื้อข้อมูล เก็บแค่ชื่อคำสั่งและ digest
create table if not exists eco_owner_log (
  id bigint generated always as identity primary key,
  account_id uuid not null references eco_accounts on delete cascade,
  key_id uuid references eco_owner_keys on delete set null,
  act text not null check (length(act) between 1 and 120),
  digest text not null,
  at timestamptz not null default now()
);
create index if not exists eco_owner_log_account on eco_owner_log (account_id, at desc);
create index if not exists eco_owner_log_key on eco_owner_log (key_id);
alter table eco_owner_keys enable row level security;
alter table eco_owner_asks enable row level security;
alter table eco_owner_log enable row level security;
