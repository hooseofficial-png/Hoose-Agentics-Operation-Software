-- ร่าง R&D (22 ธ.ค. 2026) · ยังไม่ใช้จริง · ต้องรันหลัง 001 · ดู research/01-backend-system.md
-- เหตุการณ์ใช้งาน (ปิดบังข้อมูลแล้ว) สำหรับ Dataset และ Recommendation · เก็บเฉพาะ Workspace ที่ยินยอม
create table if not exists eco_dataset_consent (
  workspace_id text primary key,
  on_since timestamptz not null default now()
);
create table if not exists eco_events (
  id bigint generated always as identity primary key,
  workspace_id text not null references eco_dataset_consent on delete cascade,
  kind text not null check (kind in ('pool_add', 'pool_remove', 'deliver', 'fix', 'accept', 'reject', 'janitor_fix', 'guard_alert', 'rec_shown', 'rec_used')),
  item text,                               -- key ของ Agent / Process / ไฟล์ ไม่ใช่เนื้อหา
  meta jsonb not null default '{}' check (length(meta::text) < 1000),
  at timestamptz not null default now()
);
create index if not exists eco_events_ws on eco_events (workspace_id, at desc);
-- ผลงาน: ยอมรับไหม แก้กี่รอบ ต้นทุนรวม
create table if not exists eco_outcomes_feedback (
  outcome_id uuid primary key references eco_outcomes on delete cascade,
  accepted boolean,
  rounds int not null default 1,
  items text[] not null default '{}',      -- ของใน Pool ตอนส่งมอบ
  cost_usd numeric(10,5) not null default 0,
  decided_at timestamptz
);
-- สรุปลูกค้าแบบสั้น ใช้แทนการอ่านไฟล์เต็มทุกครั้ง
create table if not exists eco_client_brief (
  client_id uuid primary key references eco_clients on delete cascade,
  brief jsonb not null,                    -- ตาม SHAPE.client_sum
  tokens int not null,
  files_hash text not null,                -- เปลี่ยนไฟล์แล้วต้องสรุปใหม่
  made_at timestamptz not null default now()
);
-- ยาม: อุปกรณ์ที่เข้าบัญชี และกล่องที่ล็อก
create table if not exists eco_sessions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references eco_accounts on delete cascade,
  device text not null, place text,        -- ระดับเมืองเท่านั้น
  seen_at timestamptz not null default now(),
  revoked_at timestamptz
);
create table if not exists eco_ws_passcode (
  workspace_id text primary key,
  hash text not null,                      -- argon2id ฝั่ง server
  ask_on_enter boolean not null default false,
  fails int not null default 0, locked_until timestamptz,
  set_at timestamptz not null default now()
);
create table if not exists eco_box_locks (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null,
  page text not null, box_key text not null, name text not null,
  by_account uuid not null references eco_accounts on delete cascade,
  at timestamptz not null default now(),
  unique (workspace_id, page, box_key)
);
-- งานรอส่ง Batch API (ถูกลง 50%)
create table if not exists eco_batch_jobs (
  request_id uuid primary key,
  account_id uuid not null references eco_accounts on delete cascade,
  action text not null references eco_ai_actions,
  payload jsonb not null,
  batch_id text, state text not null default 'queued' check (state in ('queued', 'sent', 'done', 'failed')),
  queued_at timestamptz not null default now(), done_at timestamptz
);
-- Recommendation: ค่านับรายชิ้นและคู่ ต่อ Workspace
create table if not exists eco_rec_items (
  workspace_id text not null, item text not null,
  uses int not null default 0, ok int not null default 0, bad int not null default 0, last_at timestamptz,
  primary key (workspace_id, item)
);
create table if not exists eco_rec_pairs (
  workspace_id text not null, a text not null, b text not null, n int not null default 0,
  primary key (workspace_id, a, b), check (a < b)
);
-- เมื่อผลงานถูกตัดสิน: อัปเดตค่านับทั้งหมดใน transaction เดียว
create or replace function eco_rec_learn(ws text, items text[], ok boolean) returns void language sql as $$
  insert into eco_rec_items (workspace_id, item, uses, ok, bad, last_at)
  select ws, i, 1, ok::int, (not ok)::int, now() from (select distinct unnest(items) i) x
  on conflict (workspace_id, item) do update set uses = eco_rec_items.uses + 1, ok = eco_rec_items.ok + excluded.ok, bad = eco_rec_items.bad + excluded.bad, last_at = now();
  insert into eco_rec_pairs (workspace_id, a, b, n)
  select ws, x.i, y.i, 1 from (select distinct unnest(items) i) x join (select distinct unnest(items) i) y on x.i < y.i where ok
  on conflict (workspace_id, a, b) do update set n = eco_rec_pairs.n + 1;
$$;
