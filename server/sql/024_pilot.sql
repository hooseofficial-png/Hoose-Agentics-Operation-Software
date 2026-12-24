-- เจ้าชมพู (ผู้ช่วยกลาง): สิทธิ์ View / Edit ต่อ Workspace และต่อแอปที่เชื่อม · รายการที่เสนอแล้วรอคนอนุมัติ · รันซ้ำได้
insert into eco_ai_actions (id, credits, needs_create, max_in, max_out) values ('pilot', 4, false, 100000, 6000)
  on conflict (id) do update set credits = excluded.credits, needs_create = excluded.needs_create, max_in = excluded.max_in, max_out = excluded.max_out;

-- แอปที่เชื่อมไว้ก่อนหน้านี้และที่เชื่อมใหม่เริ่มที่ดูอย่างเดียวเสมอ
alter table eco_sources add column if not exists access text not null default 'view';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'eco_sources_access') then alter table eco_sources add constraint eco_sources_access check (access in ('view', 'edit')); end if;
end $$;

-- ไม่มีแถว = edit (ทุกการแก้ต้องให้คนกดอนุมัติอยู่แล้ว) · สมาชิกที่ดูได้อย่างเดียวแก้ไม่ได้ไม่ว่าแถวนี้จะบอกอะไร
create table if not exists eco_pilot_access (
  account_id uuid not null references eco_accounts on delete cascade,
  workspace_id text not null references eco_workspaces on delete cascade,
  access text not null check (access in ('view', 'edit')),
  updated_at timestamptz not null default now(),
  primary key (account_id, workspace_id)
);
create index if not exists eco_pilot_access_ws on eco_pilot_access (workspace_id);

create table if not exists eco_pilot_actions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references eco_accounts on delete cascade,
  workspace_id text not null references eco_workspaces on delete cascade,
  space_id text not null,                 -- id ที่บัญชีนี้เห็น (Workspace ร่วม = p_…)
  source_id uuid references eco_sources on delete cascade,
  kind text not null check (kind in ('app', 'space')),
  tool text not null check (length(tool) between 1 and 120),
  args jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'running', 'done', 'failed', 'rejected')),
  result text,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  check ((kind = 'app') = (source_id is not null))
);
create index if not exists eco_pilot_actions_account on eco_pilot_actions (account_id, created_at);
create index if not exists eco_pilot_actions_ws on eco_pilot_actions (workspace_id);
create index if not exists eco_pilot_actions_source on eco_pilot_actions (source_id);
alter table eco_pilot_access enable row level security;
alter table eco_pilot_actions enable row level security;
