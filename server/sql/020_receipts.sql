-- ใบเสร็จที่ตรวจพบใน Gmail ที่เจ้าของบัญชีเชื่อมไว้ (UI-09) · เก็บแค่ชื่อผู้รับเงิน ยอด วันที่ ไม่เก็บเนื้ออีเมล · รันซ้ำได้
create table if not exists eco_receipts (
  source_id uuid not null references eco_sources on delete cascade,   -- เลิกเชื่อมกล่องเมล = ใบเสร็จหายด้วย
  msg_id text not null,
  account_id uuid not null references eco_accounts on delete cascade,
  kind text not null check (kind in ('receipt','invoice')),
  vendor text not null default '',
  vendor_key text not null default '',
  amount numeric(12,2) check (amount > 0),
  currency text check (currency in ('THB','USD')),
  ref text not null default '',
  mid text not null default '',                                       -- hash ของ Message-ID ใช้จับฉบับซ้ำข้ามกล่อง
  paid_at timestamptz not null,
  skip text not null default '' check (skip in ('','amount','sender','zero')),
  primary key (source_id, msg_id),
  check (skip <> '' or (amount is not null and currency is not null and vendor_key <> ''))
);
create index if not exists eco_receipts_account on eco_receipts (account_id, paid_at);
create table if not exists eco_receipt_rules (
  account_id uuid not null references eco_accounts on delete cascade,
  vendor_key text not null check (length(vendor_key) between 1 and 200),
  rule text not null check (rule in ('month','once','no')),
  at timestamptz not null default now(),
  primary key (account_id, vendor_key)
);
alter table eco_receipts enable row level security;
alter table eco_receipt_rules enable row level security;
