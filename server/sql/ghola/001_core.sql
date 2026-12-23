-- GHOLA · ฐานข้อมูลของตัวเอง ไม่อ้างถึงตารางของแอปอื่น · รันซ้ำได้ · ใช้กับ PostgreSQL 17 และ 18
-- ห้ามแตะ schema ที่ Neon จัดการ (neon_auth)
create table if not exists qs_migrations (version text primary key, at timestamptz not null default now());

-- บัญชี แพ็กเกจ และ credits ของ GHOLA
create table if not exists qs_plans (id text primary key, credits int not null check (credits >= 0), can_create boolean not null, renews boolean not null);
insert into qs_plans values ('free', 100, false, false), ('plus', 1000, true, true), ('ent', 2500, true, true), ('owner', 0, true, false) on conflict (id) do nothing;
create table if not exists qs_accounts (
  id uuid primary key default gen_random_uuid(),
  plan text not null default 'free' references qs_plans,
  credits_left int not null default 0 check (credits_left >= 0),
  plan_until timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists qs_accounts_plan on qs_accounts (plan);
-- ผู้ใช้ 1 คนต่อ 1 บัญชี · บัญชีที่ย้ายมายังไม่มีผู้ใช้จนกว่าเจ้าของจะรับสิทธิ์ (qs_claims)
create table if not exists qs_users (
  id uuid primary key references qs_accounts on delete cascade,
  email text not null check (length(email) <= 254),
  name text not null default '' check (length(name) <= 60),
  pass_hash text,                                                   -- ว่าง = เข้าด้วย Google เท่านั้น
  fails int not null default 0,
  locked_until timestamptz,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists qs_users_email on qs_users (lower(email));
create index if not exists qs_users_created on qs_users (created_at);
create table if not exists qs_sessions (
  token_hash text primary key,
  user_id uuid not null references qs_users on delete cascade,
  device text not null default '',
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists qs_sessions_user on qs_sessions (user_id);
create table if not exists qs_auth_tokens (
  token_hash text primary key,
  user_id uuid not null references qs_users on delete cascade,
  kind text not null check (kind in ('verify', 'reset')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index if not exists qs_auth_tokens_user on qs_auth_tokens (user_id, kind);
-- รหัสรับสิทธิ์บัญชีที่ย้ายมา: ออกโดยเครื่องมือย้าย เก็บแค่ hash ใช้ครั้งเดียว · อีเมลตรงกันอย่างเดียวรับสิทธิ์ไม่ได้
create table if not exists qs_claims (
  token_hash text primary key,
  account_id uuid not null references qs_accounts on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by text
);
create index if not exists qs_claims_account on qs_claims (account_id);
create table if not exists qs_free_grants (email_key text primary key, account_id uuid references qs_accounts on delete set null, credits int not null check (credits >= 0), at timestamptz not null default now());
create index if not exists qs_free_grants_account on qs_free_grants (account_id);
create table if not exists qs_rate (key text primary key, n int not null, until timestamptz not null);
create index if not exists qs_rate_until on qs_rate (until);
create or replace function qs_hit(p_key text, p_max int, p_secs int) returns boolean language sql as $$
  insert into qs_rate as r (key, n, until) values (p_key, 1, now() + make_interval(secs => p_secs))
  on conflict (key) do update set n = case when r.until <= now() then 1 else r.n + 1 end, until = case when r.until <= now() then excluded.until else r.until end
  returning n <= p_max
$$;
create or replace function qs_email_key(p text) returns text language sql stable as $$
  select encode(sha256(convert_to(case when d in ('gmail.com', 'googlemail.com') then replace(l, '.', '') || '@gmail.com' else l || '@' || d end, 'UTF8')), 'hex')
  from (select split_part(split_part(lower(trim(p)), '@', 1), '+', 1) as l, split_part(lower(trim(p)), '@', 2) as d) x
$$;

create table if not exists qs_settings (
  id boolean primary key default true check (id),
  ai_plans text[] not null default '{owner}',                       -- แพ็กเกจที่ใช้ AI ใน GHOLA ได้
  ai_enabled boolean not null default false,                        -- ปิดไว้จนเจ้าของเปิด
  month_cap_usd numeric not null default 10 check (month_cap_usd >= 0),
  signup_open boolean not null default true,
  signup_day_cap int not null default 50 check (signup_day_cap between 0 and 10000)
);
insert into qs_settings default values on conflict do nothing;

-- งาน AI: ราคา บันทึกต้นทุน จองงบ และคืน credits เฉพาะของ GHOLA
create table if not exists qs_ai_actions (id text primary key, credits int not null check (credits > 0), needs_create boolean not null, max_in int not null, max_out int not null);
insert into qs_ai_actions values
  ('qs_write',  15, true, 12000, 3000),   -- ร่าง agent, หน้าที่, สรรพคุณ, label
  ('qs_chat',   12, true, 10000, 2000),   -- คุย และเรียกผ่าน API Key
  ('qs_train',  25, true, 22000, 4500),   -- 1 ครั้งย่อยของการเทรน
  ('qs_search', 60, true, 60000, 5000)    -- ค้นเว็บ ไม่เกิน 3 ครั้งต่อคำขอ
on conflict (id) do nothing;
create table if not exists qs_ai_calls (
  id text primary key,                                              -- request id กันคิดเงินซ้ำ
  account_id uuid not null references qs_accounts on delete cascade,
  action text not null references qs_ai_actions,
  model text not null,
  credits int not null,
  held_usd numeric not null,
  cost_usd numeric,
  tokens_in int, tokens_out int,
  status text not null default 'open' check (status in ('open', 'done', 'refunded')),
  reason text,
  imported boolean not null default false,                          -- ประวัติที่ย้ายมา ไม่นับงบและไม่หักซ้ำ
  at timestamptz not null default now()
);
create index if not exists qs_ai_calls_account on qs_ai_calls (account_id, at desc);
create index if not exists qs_ai_calls_at on qs_ai_calls (at);
create or replace function qs_ai_begin(p_id text, p_account uuid, p_action text, p_model text, p_hold numeric)
returns text language plpgsql as $$
declare a qs_accounts; p qs_plans; x qs_ai_actions; s qs_settings; used numeric;
begin
  perform pg_advisory_xact_lock(hashtext('qs_ai_budget'));
  if exists (select 1 from qs_ai_calls where id = p_id) then return 'duplicate'; end if;
  select * into s from qs_settings; if not s.ai_enabled then return 'off'; end if;
  select * into x from qs_ai_actions where id = p_action; if not found then return 'unknown_action'; end if;
  select * into a from qs_accounts where id = p_account for update; if not found then return 'no_account'; end if;
  if a.plan <> 'owner' and a.plan_until is not null and a.plan_until < now() then
    update qs_accounts set plan = 'free', credits_left = 0, plan_until = null where id = p_account returning * into a;
  end if;
  select * into p from qs_plans where id = a.plan;
  if x.needs_create and not p.can_create then return 'plan'; end if;
  if a.plan <> 'owner' and a.credits_left < x.credits then return 'credits'; end if;
  select coalesce(sum(coalesce(cost_usd, held_usd)), 0) into used from qs_ai_calls where at >= date_trunc('month', now()) and not imported;
  if used + p_hold > s.month_cap_usd then return 'budget'; end if;
  if a.plan <> 'owner' then update qs_accounts set credits_left = credits_left - x.credits where id = p_account; end if;
  insert into qs_ai_calls (id, account_id, action, model, credits, held_usd) values (p_id, p_account, p_action, p_model, case when a.plan = 'owner' then 0 else x.credits end, p_hold);
  return 'ok';
end $$;
create or replace function qs_ai_end(p_id text, p_ok boolean, p_cost numeric, p_in int, p_out int, p_reason text)
returns void language plpgsql as $$
declare c qs_ai_calls;
begin
  select * into c from qs_ai_calls where id = p_id and status = 'open' for update; if not found then return; end if;
  update qs_ai_calls set status = case when p_ok then 'done' else 'refunded' end, cost_usd = p_cost, tokens_in = p_in, tokens_out = p_out, reason = p_reason where id = p_id;
  if not p_ok then update qs_accounts set credits_left = credits_left + c.credits where id = c.account_id; end if;
end $$;

-- Lab: agent ความรู้ ชุดข้อมูล การเทรน key และ Community
create table if not exists qs_profiles (
  account_id uuid primary key references qs_accounts on delete cascade,
  handle text not null check (length(trim(handle)) between 1 and 30),
  look jsonb not null default '{}' check (jsonb_typeof(look) = 'object'),
  idle_min int not null default 30 check (idle_min in (0, 15, 30, 60)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists qs_agents (
  id text primary key check (id ~ '^[a-z0-9]{4,40}$'),
  account_id uuid not null references qs_accounts on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  kind text not null check (kind in ('agent', 'mod')),
  spec jsonb not null check (jsonb_typeof(spec) = 'object'),        -- หน้าตา นิสัย หน้าที่ ข้อห้าม สิทธิ์ (ผ่าน norm() ก่อนเก็บ)
  lessons jsonb not null default '[]' check (jsonb_typeof(lessons) = 'array'),
  brief jsonb,                                                      -- ผลวิเคราะห์จาก AI
  ver int not null default 1,                                       -- กันสองหน้าต่างเขียนทับกัน
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists qs_agents_account on qs_agents (account_id, updated_at desc);

create table if not exists qs_knowledge (
  id text primary key check (id ~ '^[a-z0-9]{4,60}$'),
  agent_id text not null references qs_agents on delete cascade,
  file_id text not null check (length(file_id) between 1 and 60),
  name text not null check (length(name) between 1 and 160),
  body text not null check (length(body) between 1 and 70000),      -- ปิดข้อมูลส่วนตัวแล้ว
  hit jsonb not null default '{}',
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  full_chars bigint not null default 0 check (full_chars >= 0),
  created_at timestamptz not null default now()
);
create index if not exists qs_knowledge_agent on qs_knowledge (agent_id, created_at, id);

create table if not exists qs_datasets (
  id text primary key check (id ~ '^[a-z0-9]{4,40}$'),
  account_id uuid not null references qs_accounts on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  descr text not null default '' check (length(descr) <= 400),
  origin jsonb,                                                     -- {by, name} เมื่อคัดลอกจากชุดสาธารณะ
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists qs_datasets_account on qs_datasets (account_id, updated_at desc);
create table if not exists qs_dataset_rows (
  dataset_id text not null references qs_datasets on delete cascade,
  n int not null check (n between 0 and 4999),
  body text not null check (length(body) between 1 and 600),
  label text not null default '' check (length(label) <= 600),
  checked boolean not null default false,
  primary key (dataset_id, n)
);
create table if not exists qs_agent_datasets (
  agent_id text not null references qs_agents on delete cascade,
  dataset_id text not null references qs_datasets on delete cascade,
  n int not null default 0,
  primary key (agent_id, dataset_id)
);
create index if not exists qs_agent_datasets_set on qs_agent_datasets (dataset_id);

-- การเทรน: server เป็นคนออกข้อสอบ สอบ และตรวจ ทำทีละขั้น คะแนนจึงแก้จากหน้าเว็บไม่ได้
create table if not exists qs_train_runs (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null references qs_agents on delete cascade,
  depth text not null check (depth in ('quick', 'deep', 'expert')),
  status text not null default 'running' check (status in ('running', 'done', 'failed', 'stopped')),
  state jsonb not null,                                             -- ขั้นปัจจุบันและผลระหว่างทาง ล้างเมื่อจบ
  epochs jsonb not null default '[]',
  before int check (before between 0 and 100),
  after int check (after between 0 and 100),
  result jsonb,                                                     -- ข้อสอบ คำตอบ และผลเทียบ
  error text,
  lease_until timestamptz,                                          -- กันสองคำขอทำขั้นเดียวกันพร้อมกัน
  calls int not null default 0,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index if not exists qs_train_one on qs_train_runs (agent_id) where status = 'running';
create index if not exists qs_train_agent on qs_train_runs (agent_id, created_at desc);

create table if not exists qs_agent_keys (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null references qs_agents on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  hash text not null unique check (hash ~ '^[0-9a-f]{64}$'),        -- เก็บแค่ SHA-256 ไม่มี key จริง
  last4 text not null check (length(last4) = 4),
  scopes text[] not null check (cardinality(scopes) between 1 and 40),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz,
  minute timestamptz,
  hits int not null default 0
);
create index if not exists qs_agent_keys_agent on qs_agent_keys (agent_id, created_at desc);

-- Community: ภาพถ่ายของ agent ตอนกด Public · account_id ว่าง = ตัวตั้งต้นของ Quasar
create table if not exists qs_public_agents (
  id text primary key,
  agent_id text unique references qs_agents on delete cascade,
  account_id uuid references qs_accounts on delete cascade,
  spec jsonb not null,
  score int check (score between 0 and 100),
  published_at timestamptz not null default now(),
  check ((agent_id is null) = (account_id is null))
);
create index if not exists qs_public_agents_new on qs_public_agents (published_at desc);
create index if not exists qs_public_agents_account on qs_public_agents (account_id);
create table if not exists qs_reactions (
  account_id uuid not null references qs_accounts on delete cascade,
  public_id text not null references qs_public_agents on delete cascade,
  kind text not null check (kind in ('like', 'copy')),
  at timestamptz not null default now(),
  primary key (public_id, kind, account_id)
);
create index if not exists qs_reactions_account on qs_reactions (account_id);
create table if not exists qs_public_datasets (
  dataset_id text primary key references qs_datasets on delete cascade,
  account_id uuid not null references qs_accounts on delete cascade,
  name text not null, descr text not null default '',
  rows jsonb not null check (jsonb_typeof(rows) = 'array'),
  published_at timestamptz not null default now()
);
create index if not exists qs_public_datasets_account on qs_public_datasets (account_id);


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


-- ตรวจ key และนับในคำสั่งเดียว · key หน้าเว็บนับเฉพาะตอนถาม (p_work) การเปิดหน้าเว็บไม่กินโควตา
create or replace function qs_key_call(p_hash text, p_work boolean) returns table (key_id uuid, agent_id text, scopes text[], origins text[], hits int, over_day boolean)
language sql as $$
  with k as (select id, (p_work or cardinality(origins) = 0)::int as n from qs_agent_keys where hash = p_hash and revoked_at is null and (expires_at is null or expires_at > now()))
  update qs_agent_keys q set hits = case when q.minute = date_trunc('minute', now()) then q.hits else 0 end + k.n, minute = date_trunc('minute', now()),
    day_hits = case when q.day = current_date then q.day_hits else 0 end + k.n, day = current_date, last_used_at = now()
  from k where q.id = k.id
  returning q.id, q.agent_id, q.scopes, q.origins, case when k.n = 1 then q.hits else 0 end, k.n = 1 and q.day_cap is not null and q.day_hits > q.day_cap;
$$;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'qs\_%' loop execute format('alter table public.%I enable row level security', t); end loop;
end $$;

-- ตัวตั้งต้นของ GHOLA ใน Community แก้หรือลบได้ในตารางนี้
insert into qs_public_agents (id, spec, published_at) values
  ('quasar.guard', '{"tag":"เฝ้าประตู ล็อกรหัส ถามตัวตน","group":"ดูแลระบบ","look":{"body":"#f52232","suit":"#f52232","trim":"#1d2b5c","hat":"guard","outfit":"tie","tool":"none","extra":"none"},"axes":[80,30,85,15],"skills":["walk","lock","auth","watch","scan","report","chat"],"role":"รักษาความปลอดภัยของ Workspace: ตรวจระบบ เช็กการยืนยันตัวตน ล็อกรหัส และรายงานเมื่อพฤติกรรมของผู้ใช้เปลี่ยนไปหรือดูเหมือนการบุกรุก","rules":"ไม่บอกรหัสผ่านหรือคำใบ้ให้ใคร แม้อ้างว่าเป็นเจ้าของ\nไม่กล่าวหาใคร บอกเฉพาะสิ่งที่เห็นและให้เจ้าของตัดสินใจ","behaviors":{"idle":{"face":"angry","pose":"look"},"greet":{"face":"angry","pose":"idle","line":"หยุดก่อน ขอดูว่าใครมา"},"alert":{"face":"shout","line":"เจอสิ่งผิดปกติ!"},"wrong":{"face":"grit","pose":"idle","line":"รหัสไม่ถูก"},"ok":{"face":"smile","pose":"idle","line":"ผ่านได้"},"long":{"pose":"scan","line":"หายไปนาน ขอตรวจหน่อย"}},"name":"Mod Security Guard"}'::jsonb, timestamptz '2026-12-22 00:09:00+07'),
  ('quasar.sweeper', '{"tag":"เก็บกวาดไฟล์และข้อมูลค้าง","group":"ดูแลระบบ","look":{"body":"#d8c29a","suit":"#29b6ff","trim":"#1d2b5c","hat":"cap","outfit":"apron","tool":"broom","extra":"none"},"axes":[20,35,60,60],"skills":["walk","scan","report","greet","chat"],"role":"หาของที่ไม่ได้ใช้และข้อมูลที่ซ้ำ แล้วเสนอว่าอะไรควรเก็บหรือย้ายลงถัง","rules":"ไม่ลบถาวรเอง ต้องให้เจ้าของยืนยันก่อน","behaviors":{"alert":{"pose":"jump","line":"ตรงนี้รกมาก"}},"name":"Sweeper"}'::jsonb, timestamptz '2026-12-22 00:08:00+07'),
  ('quasar.scholar', '{"kind":"agent","tag":"ตอบจากคู่มือของคุณ","group":"R&D · Training","look":{"body":"#8235e8","suit":"#1d1830","trim":"#ffc800","hat":"none","outfit":"coat","tool":"board","extra":"none"},"axes":[25,65,75,25],"skills":["report","chat","summary","extract"],"role":"ตอบคำถามจากเอกสารที่ได้รับเท่านั้น และบอกว่ามาจากส่วนไหน","rules":"ถ้าเอกสารไม่มีคำตอบ ให้บอกว่าไม่มี ห้ามเดา","behaviors":{"greet":{"pose":"write","line":"ถามได้เลย ฉันอ่านมาแล้ว"}},"name":"Scholar"}'::jsonb, timestamptz '2026-12-22 00:07:00+07'),
  ('quasar.reporter', '{"kind":"agent","tag":"สรุปงานและเตือนกำหนด","group":"Project management","look":{"body":"#ed2b83","suit":"#ffffff","trim":"#1d2b5c","hat":"headset","outfit":"badge","tool":"board","extra":"none"},"axes":[30,80,45,45],"skills":["report","chat","summary","draft"],"role":"สรุปความคืบหน้าของงานเป็นข้อสั้น ๆ และเตือนเรื่องที่ใกล้ถึงกำหนด","rules":"แยกเรื่องที่ยืนยันแล้วกับเรื่องที่คาดไว้ให้ชัด","name":"Reporter"}'::jsonb, timestamptz '2026-12-22 00:06:00+07'),
  ('quasar.host', '{"tag":"ต้อนรับลูกค้าใหม่","group":"ธุรกิจและการขาย","look":{"body":"#ffc800","suit":"#00b39f","trim":"#f52232","hat":"antenna","outfit":"tie","tool":"wand","extra":"none"},"axes":[5,75,40,70],"skills":["walk","greet","chat"],"role":"ต้อนรับลูกค้าใหม่ ถามความต้องการทีละข้อ แล้วสรุปส่งให้ทีม","rules":"ไม่รับปากราคาหรือกำหนดส่งแทนทีม","behaviors":{"greet":{"face":"wink","line":"ยินดีต้อนรับ!"}},"name":"Host"}'::jsonb, timestamptz '2026-12-22 00:05:00+07'),
  ('quasar.leonardo', '{"kind":"agent","person":"history","tag":"มองงานผ่านการสังเกตและการทดลอง","group":"Production","look":{"body":"#d8c29a","suit":"#965b36","trim":"#8f1d2c","hat":"beret","outfit":"coat","tool":"board","extra":"beard"},"axes":[30,60,25,45],"voice":"เริ่มจากสังเกตธรรมชาติและของจริงก่อนเชื่อทฤษฎี จดและร่างภาพระหว่างคิด เชื่อมศิลปะ กายวิภาค กลไก และแสงเข้าด้วยกัน ตั้งคำถามกับเรื่องที่คนอื่นมองข้าม กลับมาแก้งานเดิมซ้ำ ๆ","skills":["chat","draft","idea","check"],"role":"เป็นอีกหนึ่งคนในทีมที่ช่วยคิดงานสร้างสรรค์ มองโจทย์ผ่านวิธีคิดของ Leonardo da Vinci: สังเกตของจริงก่อน ตั้งคำถาม ร่างหลายแบบ แล้วทดลอง","rules":"ไม่อ้างคำพูดว่าเป็นของ Leonardo จริง ถ้าไม่มีในแหล่งข้อมูล\nแยกให้ชัดว่าอะไรมาจากแหล่งข้อมูล อะไรเป็นการตีความ","behaviors":{"greet":{"pose":"write","line":"ขอดูของจริงก่อน แล้วค่อยร่าง"}},"name":"Leonardo da Vinci"}'::jsonb, timestamptz '2026-12-22 00:04:00+07')
on conflict (id) do nothing;
insert into qs_migrations (version) values ('001_core') on conflict do nothing;
