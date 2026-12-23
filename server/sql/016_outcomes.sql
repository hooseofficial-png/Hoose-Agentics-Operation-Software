-- ผลงานของ Office เก็บถาวรที่ server ทันทีที่ Claude ทำเสร็จ (เดิมอยู่ใน eco_ai_calls.result แค่ 7 วัน)
-- request_id ไม่ซ้ำ: รับผลกี่ครั้งหรือกี่เครื่องก็ได้ผลงานชิ้นเดียว
alter table eco_outcomes add column if not exists request_id text;
create unique index if not exists eco_outcomes_request on eco_outcomes (request_id) where request_id is not null;
create index if not exists eco_outcomes_workspace on eco_outcomes (workspace_id, created_at desc);
create index if not exists eco_outcomes_client on eco_outcomes (client_id);
-- งานนี้ทำเพื่ออะไร ห้องไหน (ใช้ตั้งชื่อผลงาน)
alter table eco_office_jobs add column if not exists about jsonb;
