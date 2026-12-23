-- งานของห้องเป็นของ Workspace ไม่ใช่ของคนกด: สมาชิกหลายคนกดพร้อมกันได้งานเดียว หัก credits ครั้งเดียว และทุกคนรับผลได้
create table if not exists eco_office_jobs (
  workspace_id text not null references eco_workspaces on delete cascade,
  job_key text not null check (length(job_key) between 8 and 64),   -- รหัสที่หน้าจอสร้าง: ชนิด + Objective + ห้อง + ครั้งที่
  slot text not null,                                                -- รหัสเดียวกันไม่รวมครั้งที่ = ห้องหนึ่งใน Objective หนึ่ง
  kind text not null check (kind in ('brief', 'run', 'meet')),
  request_id text not null unique,                                   -- id ใน eco_ai_calls
  account_id uuid not null references eco_accounts on delete cascade, -- คนที่สั่งก่อน เป็นคนจ่าย credits
  created_at timestamptz not null default now(),
  primary key (workspace_id, job_key)
);
create index if not exists eco_office_jobs_slot on eco_office_jobs (workspace_id, slot);
create index if not exists eco_office_jobs_account on eco_office_jobs (account_id);
alter table eco_office_jobs enable row level security;

-- จองงาน: คืนงานเดิมถ้ารหัสซ้ำ ถ้าห้องนั้นกำลังทำอยู่ หรือถ้ารันเสร็จไปแล้ว · mine = คำขอนี้เป็นคนได้ทำ
create or replace function eco_office_take(p_ws text, p_key text, p_slot text, p_kind text, p_request text, p_account uuid)
returns table (job_key text, request_id text, account_id uuid, created_at timestamptz, mine boolean) language plpgsql as $$
begin
  perform pg_advisory_xact_lock(hashtext('eco_office'), hashtext(p_ws || ' ' || p_slot));
  return query
    select j.job_key, j.request_id, j.account_id, j.created_at, false from eco_office_jobs j left join eco_ai_calls c on c.id = j.request_id
    where j.workspace_id = p_ws and (j.job_key = p_key or (j.slot = p_slot and (
      c.status = 'open' or (p_kind = 'run' and c.status = 'done') or (c.id is null and j.created_at > now() - interval '2 minutes'))))
    order by (c.status = 'open') desc nulls last, (c.status = 'done') desc nulls last, (j.job_key = p_key) desc, j.created_at desc limit 1;
  if found then return; end if;
  return query insert into eco_office_jobs as j (workspace_id, job_key, slot, kind, request_id, account_id)
    values (p_ws, p_key, p_slot, p_kind, p_request, p_account) returning j.job_key, j.request_id, j.account_id, j.created_at, true;
end $$;
