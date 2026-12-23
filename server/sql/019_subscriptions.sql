-- ค่าระบบที่บัญชีต้องจ่าย: เจ้าของบัญชีจดเอง (ยังไม่มีการดึงจากระบบชำระเงิน) · รันซ้ำได้
create table if not exists eco_subscriptions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references eco_accounts on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  amount numeric(12,2) not null check (amount > 0 and amount <= 10000000),
  currency text not null check (currency in ('THB','USD')),
  period text not null check (period in ('month','year')),
  due_month int check (due_month between 1 and 12),
  url text not null default '' check (url = '' or (url like 'https://%' and length(url) <= 300)),
  created_at timestamptz not null default now(),
  check (period = 'month' or due_month is not null)
);
create index if not exists eco_subscriptions_account on eco_subscriptions (account_id);
alter table eco_subscriptions enable row level security;
