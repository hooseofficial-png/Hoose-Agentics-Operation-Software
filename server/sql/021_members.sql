-- สมาชิกจริงของ Workspace: สิทธิ์ที่ลิงก์เชิญให้ · ใครอยู่หน้าไหน · key ของ Agent จาก GHOLA (เข้ารหัส) · รันซ้ำได้
alter table eco_party add column if not exists role text not null default 'edit';
alter table eco_party_members add column if not exists role text not null default 'edit';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'eco_party_role') then alter table eco_party add constraint eco_party_role check (role in ('edit', 'view')); end if;
  if not exists (select 1 from pg_constraint where conname = 'eco_party_members_role') then alter table eco_party_members add constraint eco_party_members_role check (role in ('edit', 'view')); end if;
end $$;

create table if not exists eco_presence (
  owner_id uuid not null references eco_accounts on delete cascade,
  space_id text not null,
  account_id uuid not null references eco_accounts on delete cascade,
  page text not null check (length(page) <= 20),
  seen_at timestamptz not null default now(),
  primary key (owner_id, space_id, account_id)
);
create index if not exists eco_presence_a on eco_presence (account_id);

create table if not exists eco_agent_keys (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references eco_accounts on delete cascade,
  space_id text not null,
  added_by uuid not null references eco_accounts on delete cascade,
  key_hash text not null,
  key_enc text not null,
  tail text not null check (length(tail) = 4),
  name text not null,
  ver int not null default 1,
  created_at timestamptz not null default now(),
  unique (owner_id, space_id, key_hash)
);
create index if not exists eco_agent_keys_by on eco_agent_keys (added_by);
alter table eco_presence enable row level security;
alter table eco_agent_keys enable row level security;
