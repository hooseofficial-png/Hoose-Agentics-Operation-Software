-- Webhook ทั่วไปที่ส่งเหตุการณ์เดิมซ้ำเก็บแถวเดียว (BUG-008) · event = กุญแจจาก server/src/hookkey.ts · ว่าง = ผู้ส่งไม่บอกรหัส เก็บทุกครั้ง · รันหลัง 004
alter table eco_source_items add column if not exists event text;
create unique index if not exists eco_source_items_event on eco_source_items (source_id, event) where event is not null;
