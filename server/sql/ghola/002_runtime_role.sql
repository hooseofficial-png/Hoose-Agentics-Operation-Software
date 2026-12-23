-- สิทธิ์ของแอปขณะรัน: อ่านเขียนข้อมูลได้ แต่สร้าง แก้ หรือลบโครงสร้างไม่ได้ และเข้า schema อื่นไม่ได้
-- role นี้ล็อกอินไม่ได้ · ให้สร้างผู้ใช้ล็อกอินแยกแล้วสั่ง grant ghola_app to <ผู้ใช้> · รันซ้ำได้
do $$ begin if not exists (select 1 from pg_roles where rolname = 'ghola_app') then create role ghola_app nologin; end if; end $$;
grant usage on schema public to ghola_app;
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'qs\_%' and tablename <> 'qs_migrations' loop
    execute format('grant select, insert, update, delete on public.%I to ghola_app', t);
    execute format('drop policy if exists app on public.%I', t);
    execute format('create policy app on public.%I to ghola_app using (true) with check (true)', t);
  end loop;
end $$;
-- ค่าคงที่ของระบบ แก้ได้เฉพาะผู้ดูแลฐาน
revoke insert, update, delete on qs_plans, qs_ai_actions, qs_settings from ghola_app;
insert into qs_migrations (version) values ('002_runtime_role') on conflict do nothing;
