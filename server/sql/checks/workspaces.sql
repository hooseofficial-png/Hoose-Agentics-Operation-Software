-- อ่านอย่างเดียว: ผลจับคู่ Workspace · unmatched_* ต้องให้คนตัดสิน ระบบไม่เดา
select (select count(*) from eco_app_state s, jsonb_array_elements(s.data->'list') l) as screens,
  (select count(*) from eco_space_map where removed_at is null) as matched,
  (select count(*) from eco_app_state s, jsonb_array_elements(s.data->'list') l where not exists (select 1 from eco_space_map m where m.owner_id = s.account_id and m.space_id = l->>'id')) as unmatched_screens,
  (select count(*) from eco_workspaces w where not exists (select 1 from eco_space_map m where m.workspace_id = w.id)) as unmatched_rows,
  (select count(*) from eco_ai_calls c where c.workspace_id is not null and not exists (select 1 from eco_space_map m where m.workspace_id = c.workspace_id)) as unmatched_ai_calls,
  (select count(*) from eco_sources s where s.workspace_id !~ '^p_' and not exists (select 1 from eco_space_map m where m.owner_id = s.account_id and m.space_id = s.workspace_id)) as unmatched_sources,
  (select count(*) from eco_files f where not exists (select 1 from eco_space_map m where m.owner_id = f.account_id and m.space_id = f.space_id)) as unmatched_files;
