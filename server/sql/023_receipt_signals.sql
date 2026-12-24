-- UI-13 Subscription: เก็บสัญญาณจากอีเมล (ตัดแล้ว / เตือน / ตัดไม่สำเร็จ) บัตรสี่ตัวท้าย และวันต่ออายุ · รันซ้ำได้
alter table eco_receipts add column if not exists sig text not null default 'paid' check (sig in ('paid','due','failed'));
alter table eco_receipts add column if not exists monthly boolean not null default false;
alter table eco_receipts add column if not exists pay_with text not null default '' check (length(pay_with) <= 30);
alter table eco_receipts add column if not exists due_on text not null default '' check (due_on = '' or due_on ~ '^\d{4}-\d{2}-\d{2}$');
-- แถวที่อ่านด้วยกฎชุดเก่า (v = 1) จะถูกอ่านใหม่จาก Gmail ครั้งถัดไป
alter table eco_receipts add column if not exists v smallint not null default 1;
-- สิทธิ์ให้ผู้ช่วย Mouse เห็นยอด Subscription · มีแถว = เจ้าของบัญชีอนุญาต
create table if not exists eco_mouse_access (
  account_id uuid primary key references eco_accounts on delete cascade,
  at timestamptz not null default now()
);
alter table eco_mouse_access enable row level security;
