-- เชื่อมแบบ Authorize (OAuth): ผู้ใช้กดอนุญาตที่เว็บเจ้าของระบบ ไม่ต้องคัดลอกอะไร · token เก็บแบบเข้ารหัส AES-256-GCM
alter table eco_sources drop constraint if exists eco_sources_kind_check;
alter table eco_sources add constraint eco_sources_kind_check check (kind in ('link','webhook','oauth'));
create table if not exists eco_oauth_tokens (
  source_id uuid primary key references eco_sources on delete cascade,
  access_enc text not null,
  refresh_enc text,
  expires_at timestamptz,
  extra jsonb not null default '{}'
);
create table if not exists eco_oauth_states (
  state_hash text primary key,
  account_id uuid not null references eco_accounts on delete cascade,
  workspace_id text not null,
  provider text not null,
  verifier_enc text,
  created_at timestamptz not null default now()
);
alter table eco_oauth_tokens enable row level security;
alter table eco_oauth_states enable row level security;
