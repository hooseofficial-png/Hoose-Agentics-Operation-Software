-- ผลงาน Sandbox เก็บถาวรที่ server ทุกรอบ (เดิมอยู่ใน JSON หน้าจอ เก็บได้ 12 รอบ และหายเมื่อสั่งทำใหม่ทับชิ้นเดิม) · รันหลัง 016
-- asset_id = รหัสผลงานในหน้าจอ: หนึ่งชิ้นใน Workspace หนึ่ง มีประวัติชุดเดียว
alter table eco_outcomes add column if not exists asset_id text;
create unique index if not exists eco_outcomes_asset on eco_outcomes (workspace_id, asset_id) where asset_id is not null;
-- request_id ไม่ซ้ำ: คำตอบเดียวกันเก็บกี่ครั้งก็ได้รอบเดียว · account_id = คนที่สั่งรอบนั้น
alter table eco_outcome_rounds add column if not exists request_id text;
alter table eco_outcome_rounds add column if not exists account_id uuid references eco_accounts on delete set null;
create unique index if not exists eco_outcome_rounds_request on eco_outcome_rounds (request_id) where request_id is not null;
create index if not exists eco_outcome_rounds_account on eco_outcome_rounds (account_id);
-- ผลงาน Office ที่เก็บไว้แล้ว: ผูกกับชิ้นใน Library (of-<รหัสงาน>) ให้แก้ต่อเป็นรอบถัดไปได้
update eco_outcomes o set asset_id = 'of-' || j.job_key from eco_office_jobs j where j.request_id = o.request_id and o.asset_id is null;
update eco_outcome_rounds r set request_id = o.request_id, account_id = o.created_by from eco_outcomes o where o.id = r.outcome_id and r.round = 1 and o.request_id is not null and r.request_id is null;
