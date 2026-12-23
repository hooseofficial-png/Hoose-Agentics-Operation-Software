-- ผลงานหนึ่งชิ้นมีงาน Claude เปิดได้งานเดียว: สมาชิกสองคนสั่งชิ้นเดียวกันพร้อมกัน คนหลังไม่ถูกหัก credits · รันหลัง 017
create table if not exists eco_asset_jobs (
  workspace_id text not null references eco_workspaces on delete cascade,
  asset_id text not null check (length(asset_id) between 1 and 80),
  request_id text not null,                                          -- id ใน eco_ai_calls ของคนที่จองไว้ล่าสุด
  account_id uuid not null references eco_accounts on delete cascade,
  created_at timestamptz not null default now(),
  primary key (workspace_id, asset_id)
);
create index if not exists eco_asset_jobs_request on eco_asset_jobs (request_id);
create index if not exists eco_asset_jobs_account on eco_asset_jobs (account_id);
alter table eco_asset_jobs enable row level security;

-- จอง: คืน null = ได้ทำ · คืน account ของคนที่กำลังทำอยู่ = ต้องรอ
-- เปิดอยู่เกิน 3 นาที (งานนี้ตอบใน 60 วินาที) หรือจองแล้วไม่เคยเริ่มเกิน 2 นาที ถือว่าค้าง จองทับได้
create or replace function eco_asset_take(p_ws text, p_asset text, p_request text, p_account uuid) returns uuid language plpgsql as $$
declare holder uuid;
begin
  perform pg_advisory_xact_lock(hashtext('eco_asset'), hashtext(p_ws || ' ' || p_asset));
  select j.account_id into holder from eco_asset_jobs j left join eco_ai_calls c on c.id = j.request_id
    where j.workspace_id = p_ws and j.asset_id = p_asset and j.request_id <> p_request
      and ((c.status = 'open' and c.at > now() - interval '3 minutes') or (c.id is null and j.created_at > now() - interval '2 minutes'));
  if found then return holder; end if;
  insert into eco_asset_jobs (workspace_id, asset_id, request_id, account_id) values (p_ws, p_asset, p_request, p_account)
    on conflict (workspace_id, asset_id) do update set request_id = excluded.request_id, account_id = excluded.account_id, created_at = now();
  return null;
end $$;
