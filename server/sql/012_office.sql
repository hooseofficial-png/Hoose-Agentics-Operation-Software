-- ออฟฟิศ: วางโครงห้อง (Haiku · 1 credit) · ประชุมทุกฝ่าย (Haiku · 2 credits) และรันงานละเอียดทั้งห้องผ่านคิว Batch ลด 50% (Sonnet · 15 credits)
-- เพดาน: (max_in × ราคาเขียน cache + max_out × ราคาขาออก) ÷ credits ≤ $0.004 · run คิดครึ่งราคาเพราะเป็น Batch
insert into eco_ai_actions values ('brief', 1, false, 6000, 900), ('run', 15, false, 24000, 6000), ('meet', 2, false, 12000, 2500) on conflict (id) do update set credits = excluded.credits, max_in = excluded.max_in, max_out = excluded.max_out;
-- คิวของ Claude: จดก่อนส่งเสมอ · batch_id ว่าง = ยังไม่รู้ว่าคำขอไปถึง Claude ไหม ต้องถาม Claude ก่อนปิดงานหรือคืน credits
create table if not exists eco_ai_batches (
  request_id text primary key references eco_ai_calls on delete cascade,
  account_id uuid not null references eco_accounts on delete cascade,
  batch_id text,
  status text not null default 'open' check (status in ('open', 'done', 'failed', 'cancelled')),
  cancel_at timestamptz,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists eco_ai_batches_account on eco_ai_batches (account_id, status);
-- หางานที่ค้างของแต่ละบัญชีได้โดยไม่ไล่ทั้งตาราง
create index if not exists eco_ai_calls_open on eco_ai_calls (account_id, at) where status = 'open';
alter table eco_ai_batches enable row level security;
