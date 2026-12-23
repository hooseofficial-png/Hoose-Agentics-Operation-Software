-- สมัครและเข้าสู่ระบบ: ยืนยันอีเมล ลืมรหัสผ่าน จำกัดจำนวนครั้ง และค่าที่เจ้าของตั้งเอง · รันซ้ำได้
alter table eco_users add column if not exists verified_at timestamptz;      -- พิสูจน์แล้วว่าเปิดอีเมลนี้ได้จริง (ลิงก์ หรือ Google)
alter table eco_users add column if not exists terms_version text;           -- ข้อตกลงฉบับที่เห็นตอนสมัคร
alter table eco_users add column if not exists terms_at timestamptz;
create index if not exists eco_users_created on eco_users (created_at);

-- คนเดียวกันใช้ a.b+1@gmail.com กับ ab@gmail.com ได้ จึงเทียบด้วยรูปแบบมาตรฐาน และเก็บแค่ hash
create or replace function eco_email_key(p text) returns text language sql stable as $$
  select encode(sha256(convert_to(case when d in ('gmail.com', 'googlemail.com') then replace(l, '.', '') || '@gmail.com' else l || '@' || d end, 'UTF8')), 'hex')
  from (select split_part(split_part(lower(trim(p)), '@', 1), '+', 1) as l, split_part(lower(trim(p)), '@', 2) as d) x
$$;

-- credits ฟรีให้ครั้งเดียวต่ออีเมล หลังยืนยันแล้วเท่านั้น · บัญชีที่มีอยู่ก่อนได้ไปแล้ว จึงบันทึกไว้ตอนสร้างตารางครั้งแรก
do $$ begin
  if to_regclass('public.eco_free_grants') is null then
    create table eco_free_grants (
      email_key text primary key,
      account_id uuid references eco_accounts on delete set null,
      credits int not null check (credits >= 0),
      at timestamptz not null default now()
    );
    insert into eco_free_grants (email_key, account_id, credits, at) select eco_email_key(email), id, 100, created_at from eco_users order by created_at on conflict do nothing;
  end if;
end $$;
create index if not exists eco_free_grants_account on eco_free_grants (account_id);

-- ลิงก์ในอีเมล: เก็บแค่ hash ใช้ได้ครั้งเดียว
create table if not exists eco_auth_tokens (
  token_hash text primary key,
  user_id uuid not null references eco_users on delete cascade,
  kind text not null check (kind in ('verify', 'reset')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index if not exists eco_auth_tokens_user on eco_auth_tokens (user_id, kind);

-- นับจำนวนครั้งต่อช่วงเวลา · key เป็น hash ของ IP หรืออีเมล ไม่เก็บของจริง
create table if not exists eco_rate (key text primary key, n int not null, until timestamptz not null);
create index if not exists eco_rate_until on eco_rate (until);
create or replace function eco_hit(p_key text, p_max int, p_secs int) returns boolean language sql as $$
  insert into eco_rate as r (key, n, until) values (p_key, 1, now() + make_interval(secs => p_secs))
  on conflict (key) do update set n = case when r.until <= now() then 1 else r.n + 1 end, until = case when r.until <= now() then excluded.until else r.until end
  returning n <= p_max
$$;

-- ค่าที่เจ้าของตั้งในหน้า Connect
create table if not exists eco_auth_settings (
  one boolean primary key default true check (one),
  signup_open boolean not null default true,
  signup_day_cap int not null default 50 check (signup_day_cap between 0 and 10000),
  legal_name text not null default '' check (length(legal_name) <= 120),
  contact_email text not null default '' check (length(contact_email) <= 200),
  updated_at timestamptz not null default now()
);
insert into eco_auth_settings default values on conflict do nothing;

alter table eco_free_grants enable row level security;
alter table eco_auth_tokens enable row level security;
alter table eco_rate enable row level security;
alter table eco_auth_settings enable row level security;
