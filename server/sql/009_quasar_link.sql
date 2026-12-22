-- Quasar รอบ 2: สถานะเปิด/ปิด การใช้งานจริง โค้ดของเจ้าของ key สำหรับหน้าเว็บ และการเชื่อมกับ QUARK · เพิ่มอย่างเดียว รันซ้ำได้
alter table qs_agents add column if not exists active boolean not null default true;
alter table qs_agents add column if not exists uses int not null default 0;            -- งานที่ทำสำเร็จ (1 งาน = 10 XP)

alter table qs_agent_keys add column if not exists origins text[] not null default '{}'; -- ไม่ว่าง = key หน้าเว็บ ใช้ได้เฉพาะเว็บเหล่านี้
alter table qs_agent_keys add column if not exists day_cap int check (day_cap between 1 and 100000);
alter table qs_agent_keys add column if not exists day date;
alter table qs_agent_keys add column if not exists day_hits int not null default 0;

-- โค้ดที่เจ้าของวางเอง: server = รันในกล่องแยก · page = รันในหน้าเว็บที่ฝัง agent
create table if not exists qs_codes (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null references qs_agents on delete cascade,
  name text not null check (name ~ '^[a-z][a-z0-9_]{1,30}$'),
  about text not null default '' check (length(about) <= 300),
  side text not null default 'server' check (side in ('server', 'page')),
  code text not null check (length(code) between 1 and 20000),
  runs int not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agent_id, name)
);

-- key นี้ถูกใช้ที่ไหน นับจากการเรียกจริง
create table if not exists qs_key_places (
  key_id uuid not null references qs_agent_keys on delete cascade,
  place text not null check (length(place) between 1 and 120),
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  n int not null default 0,
  primary key (key_id, place)
);

-- agent ที่เชื่อมเข้า QUARK ด้วย key · ไม่เก็บ key ยกเลิก key แล้วลิงก์หยุดทันที
create table if not exists qs_links (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references eco_accounts on delete cascade,
  key_id uuid not null references qs_agent_keys on delete cascade,
  created_at timestamptz not null default now(),
  unique (account_id, key_id)
);
create index if not exists qs_links_key on qs_links (key_id);

-- ตรวจ key และนับในคำสั่งเดียว (แทน qs_key_use) · key หน้าเว็บนับเฉพาะตอนถาม (p_work) การเปิดหน้าเว็บไม่กินโควตา
create or replace function qs_key_call(p_hash text, p_work boolean) returns table (key_id uuid, agent_id text, scopes text[], origins text[], hits int, over_day boolean)
language sql as $$
  with k as (select id, (p_work or cardinality(origins) = 0)::int as n from qs_agent_keys where hash = p_hash and revoked_at is null and (expires_at is null or expires_at > now()))
  update qs_agent_keys q set hits = case when q.minute = date_trunc('minute', now()) then q.hits else 0 end + k.n, minute = date_trunc('minute', now()),
    day_hits = case when q.day = current_date then q.day_hits else 0 end + k.n, day = current_date, last_used_at = now()
  from k where q.id = k.id
  returning q.id, q.agent_id, q.scopes, q.origins, case when k.n = 1 then q.hits else 0 end, k.n = 1 and q.day_cap is not null and q.day_hits > q.day_cap;
$$;
alter table qs_codes enable row level security;
alter table qs_key_places enable row level security;
alter table qs_links enable row level security;
