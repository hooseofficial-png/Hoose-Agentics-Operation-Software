-- แหล่งข้อมูลที่เชื่อมจริง: ลิงก์ (server ไปอ่านให้) และ Webhook (ระบบภายนอกส่งเข้ามา)
create table if not exists eco_sources (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references eco_accounts on delete cascade,
  workspace_id text not null,
  kind text not null check (kind in ('link','webhook')),
  app text not null default '',
  name text not null check (length(trim(name)) between 1 and 80),
  url text,
  token text unique,                      -- ส่วนหนึ่งของ URL webhook
  status text not null default 'ok',
  last_at timestamptz, last_error text,
  created_at timestamptz not null default now()
);
create index if not exists eco_sources_ws on eco_sources (account_id, workspace_id);
create table if not exists eco_source_items (
  id bigint generated always as identity primary key,
  source_id uuid not null references eco_sources on delete cascade,
  title text not null default '',
  body text not null,
  at timestamptz not null default now()
);
create index if not exists eco_source_items_src on eco_source_items (source_id, at desc);
alter table eco_sources enable row level security;
alter table eco_source_items enable row level security;
