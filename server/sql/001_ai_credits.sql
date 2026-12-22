-- แพ็กเกจ เครดิต และสมอง AI · ใช้กับ Postgres ใดก็ได้ผ่าน DATABASE_URL
create table if not exists eco_plans (
  id text primary key,
  name text not null,
  price_thb int,                           -- null = ตกลงเป็นราย
  credits int not null default 0,          -- ได้เท่าไหร่ต่อรอบ
  renews boolean not null default false,   -- true = ได้ใหม่ทุกเดือน
  can_create boolean not null default false,
  can_jobs boolean not null default false,
  max_workspaces int                       -- null = ไม่จำกัด
);
insert into eco_plans values
  ('owner', 'Unlock Premium', 0,   0,    false, true,  true,  null),
  ('free',  'เริ่มต้น',      0,   100,  false, false, false, 1),
  ('plus',  'Plus',        599, 1000, true,  true,  true,  null),
  ('ent',   'Enterprise',  1490, 2500, true, true,  true,  null)
on conflict (id) do nothing;

create table if not exists eco_accounts (
  id uuid primary key,                     -- id ผู้ใช้จากระบบล็อกอิน
  plan text not null default 'free' references eco_plans,
  credits_left int not null default 100 check (credits_left >= 0),
  plan_until timestamptz,                  -- null = ไม่มีวันหมด
  created_at timestamptz not null default now()
);

-- งานที่ใช้ AI: ราคาเป็น credits และเพดานที่ยอมให้ใช้จริง
create table if not exists eco_ai_actions (
  id text primary key,
  credits int not null check (credits > 0),
  needs_create boolean not null default false,
  max_in int not null,                     -- token ขาเข้าสูงสุด
  max_out int not null                     -- token ขาออกสูงสุด รวมการคิดในใจ
);
insert into eco_ai_actions values
  ('ask',    2,  false, 8000, 2000),
  ('think',  8,  false, 4800, 2000),
  ('create', 10, true,  6000, 2500),
  ('refine', 5,  true,  3200, 1200),
  ('team',   15, false, 8000, 4000),
  ('deliver',     10, true, 6000,  2500),  -- Presentation สัญญา เอกสาร จาก Pool
  ('deliver_ref', 20, true, 16000, 4000),  -- เหมือนกัน แต่อ่านไฟล์อ้างอิงด้วย
  ('fix',         5,  true, 4000,  1000),  -- ผู้ใช้บอกให้แก้ ตอบเฉพาะส่วนที่เปลี่ยน
  ('agent',       10, true, 3000,  2000),  -- สร้าง Agent ใหม่ (≈0.88 บาท)
  ('train',       20, true, 30000, 1500),  -- เทรน Agent ต่อ 1 ไฟล์ · Haiku (≈0.15 บาท)
  ('client_sum',  40, true, 60000, 2500),  -- สรุปลูกค้าทั้งโฟลเดอร์ · Haiku (≈0.30 บาท)
  ('pool',        30, true, 36000, 3000),  -- ผสมของใน Pool (≈4.08 บาท)
  ('act',         20, true, 8000,  1000)   -- ผู้ช่วยกลางลงมือทำ · Haiku (≈0.05 บาท ต่อรอบ)
on conflict (id) do nothing;

create table if not exists eco_ai_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,  -- ปิดไว้จนกว่าเจ้าของจะเปิด
  month_cap_usd numeric not null default 50 check (month_cap_usd >= 0)
);
insert into eco_ai_settings default values on conflict do nothing;

create table if not exists eco_ai_calls (
  id text primary key,                     -- request id จากแอป กดซ้ำไม่คิดซ้ำ
  account_id uuid not null references eco_accounts on delete cascade,
  workspace_id text,
  action text not null references eco_ai_actions,
  model text not null,
  credits int not null,
  held_usd numeric not null,
  cost_usd numeric,
  tokens_in int, tokens_out int,
  status text not null default 'open' check (status in ('open', 'done', 'refunded')),
  reason text,
  at timestamptz not null default now()
);
create index if not exists eco_ai_calls_at on eco_ai_calls (at);
create index if not exists eco_ai_calls_account on eco_ai_calls (account_id, at);

-- Agents Collection: เป็นของบัญชี ไม่ใช่ของ Workspace · เก็บความสามารถ ไม่เก็บข้อมูลลูกค้า
create table if not exists eco_agent_collection (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references eco_accounts on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  ability jsonb not null,                  -- duty, can, prompt, limits
  look jsonb not null,                     -- app, tint, gear สุ่มตอนสร้าง
  version int not null default 1,
  created_at timestamptz not null default now()
);
-- ลูกค้าและผลงานที่ส่งมอบ แยกตาม Workspace
create table if not exists eco_clients (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null,
  name text not null check (length(trim(name)) between 1 and 60)
);
create unique index if not exists eco_clients_name on eco_clients (workspace_id, lower(name));
create table if not exists eco_outcomes (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null,
  client_id uuid references eco_clients on delete set null,
  kind text not null check (kind in ('deck', 'contract', 'scope', 'template', 'flow')),
  name text not null,
  current_round int not null default 1,
  created_by uuid not null references eco_accounts on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists eco_outcome_rounds (
  outcome_id uuid not null references eco_outcomes on delete cascade,
  round int not null,
  why text not null,                       -- รอบแรก หรือสิ่งที่ผู้ใช้บอกให้แก้
  body jsonb not null,                     -- sections พร้อม who และ ref
  sources jsonb not null default '[]',
  at timestamptz not null default now(),
  primary key (outcome_id, round)
);
create table if not exists eco_workspace_agents (
  workspace_id text not null,
  agent_id uuid not null references eco_agent_collection on delete cascade,
  added_at timestamptz not null default now(),
  primary key (workspace_id, agent_id)
);

create table if not exists eco_notifications (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references eco_accounts on delete cascade,
  workspace_id text,
  kind text not null check (kind in ('chief', 'created', 'credits', 'job', 'system')),
  body text not null,
  link text,
  read_at timestamptz,
  at timestamptz not null default now()
);

-- เริ่มเรียก AI: ตรวจแพ็กเกจ หัก credits และจองงบในครั้งเดียว
create or replace function eco_ai_begin(p_id text, p_account uuid, p_workspace text, p_action text, p_model text, p_hold numeric)
returns text language plpgsql as $$
declare a eco_accounts; p eco_plans; x eco_ai_actions; s eco_ai_settings; used numeric;
begin
  perform pg_advisory_xact_lock(hashtext('eco_ai_budget'));
  if exists (select 1 from eco_ai_calls where id = p_id) then return 'duplicate'; end if;
  select * into s from eco_ai_settings;
  if not s.enabled then return 'off'; end if;
  select * into x from eco_ai_actions where id = p_action;
  if not found then return 'unknown_action'; end if;
  select * into a from eco_accounts where id = p_account for update;
  if not found then return 'no_account'; end if;
  if a.plan <> 'owner' and a.plan_until is not null and a.plan_until < now() then
    update eco_accounts set plan = 'free', credits_left = 0, plan_until = null where id = p_account returning * into a;
  end if;
  select * into p from eco_plans where id = a.plan;
  if x.needs_create and not p.can_create then return 'plan'; end if;
  if a.plan <> 'owner' and a.credits_left < x.credits then return 'credits'; end if;
  select coalesce(sum(coalesce(cost_usd, held_usd)), 0) into used from eco_ai_calls where at >= date_trunc('month', now());
  if used + p_hold > s.month_cap_usd then return 'budget'; end if;
  if a.plan <> 'owner' then update eco_accounts set credits_left = credits_left - x.credits where id = p_account; end if;
  insert into eco_ai_calls (id, account_id, workspace_id, action, model, credits, held_usd)
    values (p_id, p_account, p_workspace, p_action, p_model, case when a.plan = 'owner' then 0 else x.credits end, p_hold);
  return 'ok';
end $$;

-- จบงาน: สำเร็จ = เก็บค่าจริง · ไม่สำเร็จ = คืน credits ให้ผู้ใช้ แต่ยังนับเงินที่เสียจริง
create or replace function eco_ai_end(p_id text, p_ok boolean, p_cost numeric, p_in int, p_out int, p_reason text)
returns void language plpgsql as $$
declare c eco_ai_calls;
begin
  select * into c from eco_ai_calls where id = p_id and status = 'open' for update;
  if not found then return; end if;
  update eco_ai_calls set status = case when p_ok then 'done' else 'refunded' end, cost_usd = p_cost, tokens_in = p_in, tokens_out = p_out, reason = p_reason where id = p_id;
  if not p_ok then update eco_accounts set credits_left = credits_left + c.credits where id = c.account_id; end if;
end $$;

-- เริ่มหรือต่อ Plus / Enterprise · เรียกจาก webhook ของระบบรับเงินหลังตรวจลายเซ็นแล้วเท่านั้น
create or replace function eco_plan_paid(p_account uuid, p_plan text, p_until timestamptz)
returns void language sql as $$
  update eco_accounts set plan = p.id, plan_until = p_until, credits_left = p.credits from eco_plans p where p.id = p_plan and p.renews and eco_accounts.id = p_account and eco_accounts.plan <> 'owner';
$$;

-- เบราว์เซอร์อ่านตรงไม่ได้ เข้าผ่าน server เท่านั้น
do $$ declare t text; begin
  foreach t in array array['eco_plans','eco_accounts','eco_ai_actions','eco_ai_settings','eco_ai_calls','eco_agent_collection','eco_workspace_agents','eco_notifications','eco_clients','eco_outcomes','eco_outcome_rounds'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
