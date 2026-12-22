-- Workspace ร่วมกันด้วย Party Code: เจ้าของแชร์รหัส คนอื่นเข้าร่วมแล้วเห็นและแก้ Workspace เดียวกัน
create table if not exists eco_party (
  code text primary key check (code ~ '^[A-Z0-9]{6,8}$'),
  owner_id uuid not null references eco_accounts on delete cascade,
  space_id text not null,
  name text not null default '',
  created_at timestamptz not null default now(),
  unique (owner_id, space_id)
);
create table if not exists eco_party_members (
  owner_id uuid not null references eco_accounts on delete cascade,
  space_id text not null,
  member_id uuid not null references eco_accounts on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (owner_id, space_id, member_id)
);
create index if not exists eco_party_members_m on eco_party_members (member_id);
create table if not exists eco_shared_space (
  owner_id uuid not null references eco_accounts on delete cascade,
  space_id text not null,
  data jsonb not null,
  ver int not null default 1,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key (owner_id, space_id)
);
alter table eco_party enable row level security;
alter table eco_party_members enable row level security;
alter table eco_shared_space enable row level security;
