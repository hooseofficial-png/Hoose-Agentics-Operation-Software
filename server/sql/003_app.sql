-- ผู้ใช้ การเข้าสู่ระบบ และ Workspace ของแอปจริง (ระยะ 1)
create table if not exists eco_users (
  id uuid primary key references eco_accounts on delete cascade,
  email text not null,
  name text not null default '',
  pass_hash text not null,                 -- scrypt
  fails int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists eco_users_email on eco_users (lower(email));
create table if not exists eco_user_sessions (
  token_hash text primary key,             -- sha256 ของ token ใน cookie
  user_id uuid not null references eco_users on delete cascade,
  device text not null default '',
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists eco_user_sessions_user on eco_user_sessions (user_id);
create table if not exists eco_workspaces (
  id text primary key,
  name text not null check (length(trim(name)) between 1 and 60),
  owner_id uuid not null references eco_accounts on delete cascade,
  join_code text unique,
  created_at timestamptz not null default now()
);
create table if not exists eco_members (
  workspace_id text not null references eco_workspaces on delete cascade,
  account_id uuid not null references eco_accounts on delete cascade,
  role text not null default 'edit' check (role in ('owner', 'edit', 'view')),
  primary key (workspace_id, account_id)
);
-- เปิด AI ไว้หลังเจ้าของใส่ key แล้ว · งบรวมต่อเดือนตั้งที่ eco_ai_settings.month_cap_usd
-- ข้อมูลหน้าจอทั้งหมดของบัญชี (Workspaces, Agents, Pool, Library ฯลฯ ตามรูปแบบต้นแบบ)
create table if not exists eco_app_state (
  account_id uuid primary key references eco_accounts on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
