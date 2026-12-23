-- Agent ภายนอกที่บัญชีนี้เชื่อมด้วย API key · key เข้ารหัสด้วย TOKEN_KEY ไม่ส่งกลับหน้าเว็บ · รันซ้ำได้
create table if not exists eco_agent_links (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references eco_accounts on delete cascade,
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  key_box text not null,
  card jsonb not null default '{}' check (jsonb_typeof(card) = 'object'),   -- ข้อมูลสาธารณะล่าสุดจาก API
  created_at timestamptz not null default now(),
  checked_at timestamptz,
  unique (account_id, key_hash)
);
alter table eco_agent_links enable row level security;
