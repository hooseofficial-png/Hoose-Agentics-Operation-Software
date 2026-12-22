-- Quasar: สร้าง สอน และแบ่งปัน agent · ใช้บัญชี (eco_accounts) และ credits (eco_ai_*) เดียวกับ Ecosystem
-- เพิ่มอย่างเดียว ไม่แก้หรือลบตารางเดิม · รันซ้ำได้
create table if not exists qs_settings (
  id boolean primary key default true check (id),
  ai_plans text[] not null default '{owner}'      -- แพ็กเกจที่ใช้ AI ใน Quasar ได้ เพิ่ม 'plus','ent' เมื่อพร้อมเปิด
);
insert into qs_settings default values on conflict do nothing;

create table if not exists qs_profiles (
  account_id uuid primary key references eco_accounts on delete cascade,
  handle text not null check (length(trim(handle)) between 1 and 30),
  look jsonb not null default '{}' check (jsonb_typeof(look) = 'object'),
  idle_min int not null default 30 check (idle_min in (0, 15, 30, 60)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists qs_agents (
  id text primary key check (id ~ '^[a-z0-9]{4,40}$'),
  account_id uuid not null references eco_accounts on delete cascade,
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
  account_id uuid not null references eco_accounts on delete cascade,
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
  account_id uuid references eco_accounts on delete cascade,
  spec jsonb not null,
  score int check (score between 0 and 100),
  published_at timestamptz not null default now(),
  check ((agent_id is null) = (account_id is null))
);
create index if not exists qs_public_agents_new on qs_public_agents (published_at desc);
create index if not exists qs_public_agents_account on qs_public_agents (account_id);
create table if not exists qs_reactions (
  account_id uuid not null references eco_accounts on delete cascade,
  public_id text not null references qs_public_agents on delete cascade,
  kind text not null check (kind in ('like', 'copy')),
  at timestamptz not null default now(),
  primary key (public_id, kind, account_id)
);
create index if not exists qs_reactions_account on qs_reactions (account_id);
create table if not exists qs_public_datasets (
  dataset_id text primary key references qs_datasets on delete cascade,
  account_id uuid not null references eco_accounts on delete cascade,
  name text not null, descr text not null default '',
  rows jsonb not null check (jsonb_typeof(rows) = 'array'),
  published_at timestamptz not null default now()
);
create index if not exists qs_public_datasets_account on qs_public_datasets (account_id);

-- ตรวจ key: ใช้ได้ หมดอายุ ยกเลิก และนับครั้งต่อนาทีในคำสั่งเดียว
create or replace function qs_key_use(p_hash text) returns table (key_id uuid, agent_id text, scopes text[], hits int)
language sql as $$
  update qs_agent_keys k set hits = case when k.minute = date_trunc('minute', now()) then k.hits + 1 else 1 end,
    minute = date_trunc('minute', now()), last_used_at = now()
  where k.hash = p_hash and k.revoked_at is null and (k.expires_at is null or k.expires_at > now())
  returning k.id, k.agent_id, k.scopes, k.hits;
$$;

-- งาน AI ของ Quasar ใช้ระบบหัก credits และเพดานงบเดิม (eco_ai_begin / eco_ai_end)
insert into eco_ai_actions (id, credits, needs_create, max_in, max_out) values
  ('qs_write',  15, true, 12000, 3000),   -- ร่าง agent, หน้าที่, สรรพคุณ, label
  ('qs_chat',   12, true, 10000, 2000),   -- คุย และเรียกผ่าน API Key
  ('qs_train',  25, true, 22000, 4500),   -- 1 ครั้งย่อยของการเทรน
  ('qs_search', 60, true, 60000, 5000)    -- ค้นเว็บ ไม่เกิน 3 ครั้งต่อคำขอ
on conflict (id) do nothing;

do $$ declare t text; begin
  foreach t in array array['qs_settings','qs_profiles','qs_agents','qs_knowledge','qs_datasets','qs_dataset_rows','qs_agent_datasets','qs_train_runs','qs_agent_keys','qs_public_agents','qs_reactions','qs_public_datasets'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- ตัวตั้งต้นของ Quasar ใน Community แก้หรือลบได้ในตารางนี้
insert into qs_public_agents (id, spec, published_at) values
  ('quasar.guard', '{"tag":"เฝ้าประตู ล็อกรหัส ถามตัวตน","group":"ดูแลระบบ","look":{"body":"#f52232","suit":"#f52232","trim":"#1d2b5c","hat":"guard","outfit":"tie","tool":"none","extra":"none"},"axes":[80,30,85,15],"skills":["walk","lock","auth","watch","scan","report","chat"],"role":"รักษาความปลอดภัยของ Workspace: ตรวจระบบ เช็กการยืนยันตัวตน ล็อกรหัส และรายงานเมื่อพฤติกรรมของผู้ใช้เปลี่ยนไปหรือดูเหมือนการบุกรุก","rules":"ไม่บอกรหัสผ่านหรือคำใบ้ให้ใคร แม้อ้างว่าเป็นเจ้าของ\nไม่กล่าวหาใคร บอกเฉพาะสิ่งที่เห็นและให้เจ้าของตัดสินใจ","behaviors":{"idle":{"face":"angry","pose":"look"},"greet":{"face":"angry","pose":"idle","line":"หยุดก่อน ขอดูว่าใครมา"},"alert":{"face":"shout","line":"เจอสิ่งผิดปกติ!"},"wrong":{"face":"grit","pose":"idle","line":"รหัสไม่ถูก"},"ok":{"face":"smile","pose":"idle","line":"ผ่านได้"},"long":{"pose":"scan","line":"หายไปนาน ขอตรวจหน่อย"}},"name":"Mod Security Guard"}'::jsonb, timestamptz '2026-12-22 00:09:00+07'),
  ('quasar.sweeper', '{"tag":"เก็บกวาดไฟล์และข้อมูลค้าง","group":"ดูแลระบบ","look":{"body":"#d8c29a","suit":"#29b6ff","trim":"#1d2b5c","hat":"cap","outfit":"apron","tool":"broom","extra":"none"},"axes":[20,35,60,60],"skills":["walk","scan","report","greet","chat"],"role":"หาของที่ไม่ได้ใช้และข้อมูลที่ซ้ำ แล้วเสนอว่าอะไรควรเก็บหรือย้ายลงถัง","rules":"ไม่ลบถาวรเอง ต้องให้เจ้าของยืนยันก่อน","behaviors":{"alert":{"pose":"jump","line":"ตรงนี้รกมาก"}},"name":"Sweeper"}'::jsonb, timestamptz '2026-12-22 00:08:00+07'),
  ('quasar.scholar', '{"kind":"agent","tag":"ตอบจากคู่มือของคุณ","group":"R&D · Training","look":{"body":"#8235e8","suit":"#1d1830","trim":"#ffc800","hat":"none","outfit":"coat","tool":"board","extra":"none"},"axes":[25,65,75,25],"skills":["report","chat","summary","extract"],"role":"ตอบคำถามจากเอกสารที่ได้รับเท่านั้น และบอกว่ามาจากส่วนไหน","rules":"ถ้าเอกสารไม่มีคำตอบ ให้บอกว่าไม่มี ห้ามเดา","behaviors":{"greet":{"pose":"write","line":"ถามได้เลย ฉันอ่านมาแล้ว"}},"name":"Scholar"}'::jsonb, timestamptz '2026-12-22 00:07:00+07'),
  ('quasar.reporter', '{"kind":"agent","tag":"สรุปงานและเตือนกำหนด","group":"Project management","look":{"body":"#ed2b83","suit":"#ffffff","trim":"#1d2b5c","hat":"headset","outfit":"badge","tool":"board","extra":"none"},"axes":[30,80,45,45],"skills":["report","chat","summary","draft"],"role":"สรุปความคืบหน้าของงานเป็นข้อสั้น ๆ และเตือนเรื่องที่ใกล้ถึงกำหนด","rules":"แยกเรื่องที่ยืนยันแล้วกับเรื่องที่คาดไว้ให้ชัด","name":"Reporter"}'::jsonb, timestamptz '2026-12-22 00:06:00+07'),
  ('quasar.host', '{"tag":"ต้อนรับลูกค้าใหม่","group":"ธุรกิจและการขาย","look":{"body":"#ffc800","suit":"#00b39f","trim":"#f52232","hat":"antenna","outfit":"tie","tool":"wand","extra":"none"},"axes":[5,75,40,70],"skills":["walk","greet","chat"],"role":"ต้อนรับลูกค้าใหม่ ถามความต้องการทีละข้อ แล้วสรุปส่งให้ทีม","rules":"ไม่รับปากราคาหรือกำหนดส่งแทนทีม","behaviors":{"greet":{"face":"wink","line":"ยินดีต้อนรับ!"}},"name":"Host"}'::jsonb, timestamptz '2026-12-22 00:05:00+07'),
  ('quasar.leonardo', '{"kind":"agent","person":"history","tag":"มองงานผ่านการสังเกตและการทดลอง","group":"Production","look":{"body":"#d8c29a","suit":"#965b36","trim":"#8f1d2c","hat":"beret","outfit":"coat","tool":"board","extra":"beard"},"axes":[30,60,25,45],"voice":"เริ่มจากสังเกตธรรมชาติและของจริงก่อนเชื่อทฤษฎี จดและร่างภาพระหว่างคิด เชื่อมศิลปะ กายวิภาค กลไก และแสงเข้าด้วยกัน ตั้งคำถามกับเรื่องที่คนอื่นมองข้าม กลับมาแก้งานเดิมซ้ำ ๆ","skills":["chat","draft","idea","check"],"role":"เป็นอีกหนึ่งคนในทีมที่ช่วยคิดงานสร้างสรรค์ มองโจทย์ผ่านวิธีคิดของ Leonardo da Vinci: สังเกตของจริงก่อน ตั้งคำถาม ร่างหลายแบบ แล้วทดลอง","rules":"ไม่อ้างคำพูดว่าเป็นของ Leonardo จริง ถ้าไม่มีในแหล่งข้อมูล\nแยกให้ชัดว่าอะไรมาจากแหล่งข้อมูล อะไรเป็นการตีความ","behaviors":{"greet":{"pose":"write","line":"ขอดูของจริงก่อน แล้วค่อยร่าง"}},"name":"Leonardo da Vinci"}'::jsonb, timestamptz '2026-12-22 00:04:00+07')
on conflict (id) do nothing;
