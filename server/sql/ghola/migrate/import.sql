-- เครื่องมือย้ายเข้า GHOLA · อยู่ใน schema แยกที่แอปเข้าไม่ถึง · รันเอกสารเดิมซ้ำได้ผลเดิม
create schema if not exists gh_migrate; revoke all on schema gh_migrate from public;
create table if not exists gh_migrate.account_map (old_id uuid primary key, new_id uuid unique, evidence jsonb not null, status text not null check (status in ('moved', 'held')), at timestamptz not null default now(), check ((status = 'moved') = (new_id is not null)));
create table if not exists gh_migrate.runs (id bigint generated always as identity primary key, at timestamptz not null default now(), doc_md5 text not null, report jsonb not null);

-- ยอดและผลตรวจของข้อมูลที่ย้ายแล้ว คิดจากตารางจริงฝั่ง GHOLA
create or replace function gh_migrate.sums() returns jsonb language sql stable set timezone = 'UTC' as $$
with who as (select new_id as account_id from gh_migrate.account_map where status = 'moved'),
profiles_r as (select md5((to_jsonb(t) - 'account_id')::text) as h from public.qs_profiles t join who w on w.account_id = t.account_id),
agents_r as (select md5((to_jsonb(t) - 'account_id')::text) as h from public.qs_agents t join who w on w.account_id = t.account_id),
datasets_r as (select md5((to_jsonb(t) - 'account_id')::text) as h from public.qs_datasets t join who w on w.account_id = t.account_id),
knowledge_r as (select md5((to_jsonb(t) - 'account_id')::text) as h from public.qs_knowledge t join who w on w.account_id = (select a.account_id from public.qs_agents a where a.id = t.agent_id)),
dataset_rows_r as (select md5((to_jsonb(t) - 'account_id')::text) as h from public.qs_dataset_rows t join who w on w.account_id = (select a.account_id from public.qs_datasets a where a.id = t.dataset_id)),
agent_datasets_r as (select md5((to_jsonb(t) - 'account_id')::text) as h from public.qs_agent_datasets t join who w on w.account_id = (select a.account_id from public.qs_agents a where a.id = t.agent_id)),
codes_r as (select md5((to_jsonb(t) - 'account_id')::text) as h from public.qs_codes t join who w on w.account_id = (select a.account_id from public.qs_agents a where a.id = t.agent_id)),
train_runs_r as (select md5((to_jsonb(t) - 'account_id')::text) as h from public.qs_train_runs t join who w on w.account_id = (select a.account_id from public.qs_agents a where a.id = t.agent_id)),
public_agents_r as (select md5((to_jsonb(t) - 'account_id')::text) as h from public.qs_public_agents t join who w on w.account_id = t.account_id),
public_datasets_r as (select md5((to_jsonb(t) - 'account_id')::text) as h from public.qs_public_datasets t join who w on w.account_id = t.account_id),
reactions_r as (select md5((to_jsonb(t) - 'account_id')::text) as h from public.qs_reactions t join who w on w.account_id = t.account_id),
agent_keys_r as (select md5((to_jsonb(t) - 'account_id')::text) as h from public.qs_agent_keys t join who w on w.account_id = (select a.account_id from public.qs_agents a where a.id = t.agent_id)),
key_places_r as (select md5((to_jsonb(t) - 'account_id')::text) as h from public.qs_key_places t join who w on w.account_id = (select a.account_id from public.qs_agent_keys k join public.qs_agents a on a.id = k.agent_id where k.id = t.key_id)),
calls_r as (select md5(jsonb_build_object('id', replace(t.id, t.account_id::text, '#'), 'action', t.action, 'model', t.model, 'credits', t.credits, 'held_usd', t.held_usd, 'cost_usd', t.cost_usd, 'tokens_in', t.tokens_in, 'tokens_out', t.tokens_out, 'status', t.status, 'reason', t.reason, 'at', t.at)::text) as h from public.qs_ai_calls t join who w on w.account_id = t.account_id where t.imported)
select jsonb_build_object('qs_profiles', (select jsonb_build_object('n', count(*), 'sum', md5(coalesce(string_agg(h, '' order by h), ''))) from profiles_r), 'qs_agents', (select jsonb_build_object('n', count(*), 'sum', md5(coalesce(string_agg(h, '' order by h), ''))) from agents_r), 'qs_datasets', (select jsonb_build_object('n', count(*), 'sum', md5(coalesce(string_agg(h, '' order by h), ''))) from datasets_r), 'qs_knowledge', (select jsonb_build_object('n', count(*), 'sum', md5(coalesce(string_agg(h, '' order by h), ''))) from knowledge_r), 'qs_dataset_rows', (select jsonb_build_object('n', count(*), 'sum', md5(coalesce(string_agg(h, '' order by h), ''))) from dataset_rows_r), 'qs_agent_datasets', (select jsonb_build_object('n', count(*), 'sum', md5(coalesce(string_agg(h, '' order by h), ''))) from agent_datasets_r), 'qs_codes', (select jsonb_build_object('n', count(*), 'sum', md5(coalesce(string_agg(h, '' order by h), ''))) from codes_r), 'qs_train_runs', (select jsonb_build_object('n', count(*), 'sum', md5(coalesce(string_agg(h, '' order by h), ''))) from train_runs_r), 'qs_public_agents', (select jsonb_build_object('n', count(*), 'sum', md5(coalesce(string_agg(h, '' order by h), ''))) from public_agents_r), 'qs_public_datasets', (select jsonb_build_object('n', count(*), 'sum', md5(coalesce(string_agg(h, '' order by h), ''))) from public_datasets_r), 'qs_reactions', (select jsonb_build_object('n', count(*), 'sum', md5(coalesce(string_agg(h, '' order by h), ''))) from reactions_r), 'qs_agent_keys', (select jsonb_build_object('n', count(*), 'sum', md5(coalesce(string_agg(h, '' order by h), ''))) from agent_keys_r), 'qs_key_places', (select jsonb_build_object('n', count(*), 'sum', md5(coalesce(string_agg(h, '' order by h), ''))) from key_places_r), 'qs_ai_calls', (select jsonb_build_object('n', count(*), 'sum', md5(coalesce(string_agg(h, '' order by h), ''))) from calls_r))
$$;

create or replace function gh_migrate.load(doc jsonb) returns jsonb language plpgsql set timezone = 'UTC' as $$
declare got jsonb; bad jsonb; report jsonb; tpl jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('gh_migrate'));
  if coalesce((doc->>'format')::int, 0) <> 1 then raise exception 'เอกสารผิดรูปแบบ'; end if;
  if (doc->'busy'->>'runs')::int > 0 or (doc->'busy'->>'calls')::int > 0 then raise exception 'ต้นทางยังมีงานค้าง: %', doc->'busy'; end if;
  -- เจ้าของเข้ามารับสิทธิ์แล้ว = ใช้งานจริงแล้ว ห้ามเขียนทับ
  if exists (select 1 from public.qs_claims c join gh_migrate.account_map m on m.new_id = c.account_id where c.used_at is not null) then raise exception 'มีเจ้าของรับสิทธิ์แล้ว ห้ามนำเข้าทับ'; end if;
  insert into gh_migrate.account_map (old_id, new_id, evidence, status) select (a->>'old_id')::uuid, case when (a->>'used')::boolean then gen_random_uuid() end, a->'evidence', case when (a->>'used')::boolean then 'moved' else 'held' end from jsonb_array_elements(doc->'accounts') a
    on conflict (old_id) do update set evidence = excluded.evidence, status = case when gh_migrate.account_map.new_id is not null then 'moved' else excluded.status end, new_id = coalesce(gh_migrate.account_map.new_id, excluded.new_id);
  -- บัญชีใหม่เริ่มที่แพ็กเกจเริ่มต้น credits 0 · ไม่ยกสิทธิ์เจ้าของหรือยอดเดิมมา
  insert into public.qs_accounts (id) select new_id from gh_migrate.account_map where status = 'moved' on conflict do nothing;
  -- แทนที่ทั้งชุดของบัญชีที่ย้าย: รันซ้ำไม่ซ้ำแถว และแถวที่ต้นทางลบไปแล้วหายตาม
  delete from public.qs_ai_calls where imported and account_id in (select new_id from gh_migrate.account_map where status = 'moved');
  delete from public.qs_reactions where account_id in (select new_id from gh_migrate.account_map where status = 'moved');
  delete from public.qs_public_datasets where account_id in (select new_id from gh_migrate.account_map where status = 'moved');
  delete from public.qs_agents where account_id in (select new_id from gh_migrate.account_map where status = 'moved');
  delete from public.qs_datasets where account_id in (select new_id from gh_migrate.account_map where status = 'moved');
  delete from public.qs_profiles where account_id in (select new_id from gh_migrate.account_map where status = 'moved');
  insert into public.qs_profiles select (jsonb_populate_record(null::public.qs_profiles, r || jsonb_build_object('account_id', m.new_id))).* from jsonb_array_elements(doc->'rows'->'qs_profiles') r join gh_migrate.account_map m on m.old_id = (r->>'account_id')::uuid and m.status = 'moved';
  insert into public.qs_agents select (jsonb_populate_record(null::public.qs_agents, r || jsonb_build_object('account_id', m.new_id))).* from jsonb_array_elements(doc->'rows'->'qs_agents') r join gh_migrate.account_map m on m.old_id = (r->>'account_id')::uuid and m.status = 'moved';
  insert into public.qs_datasets select (jsonb_populate_record(null::public.qs_datasets, r || jsonb_build_object('account_id', m.new_id))).* from jsonb_array_elements(doc->'rows'->'qs_datasets') r join gh_migrate.account_map m on m.old_id = (r->>'account_id')::uuid and m.status = 'moved';
  insert into public.qs_knowledge select (jsonb_populate_record(null::public.qs_knowledge, r)).* from jsonb_array_elements(doc->'rows'->'qs_knowledge') r;
  insert into public.qs_dataset_rows select (jsonb_populate_record(null::public.qs_dataset_rows, r)).* from jsonb_array_elements(doc->'rows'->'qs_dataset_rows') r;
  insert into public.qs_agent_datasets select (jsonb_populate_record(null::public.qs_agent_datasets, r)).* from jsonb_array_elements(doc->'rows'->'qs_agent_datasets') r;
  insert into public.qs_codes select (jsonb_populate_record(null::public.qs_codes, r)).* from jsonb_array_elements(doc->'rows'->'qs_codes') r;
  insert into public.qs_train_runs select (jsonb_populate_record(null::public.qs_train_runs, r)).* from jsonb_array_elements(doc->'rows'->'qs_train_runs') r;
  insert into public.qs_public_agents select (jsonb_populate_record(null::public.qs_public_agents, r || jsonb_build_object('account_id', m.new_id))).* from jsonb_array_elements(doc->'rows'->'qs_public_agents') r join gh_migrate.account_map m on m.old_id = (r->>'account_id')::uuid and m.status = 'moved';
  insert into public.qs_public_datasets select (jsonb_populate_record(null::public.qs_public_datasets, r || jsonb_build_object('account_id', m.new_id))).* from jsonb_array_elements(doc->'rows'->'qs_public_datasets') r join gh_migrate.account_map m on m.old_id = (r->>'account_id')::uuid and m.status = 'moved';
  insert into public.qs_reactions select (jsonb_populate_record(null::public.qs_reactions, r || jsonb_build_object('account_id', m.new_id))).* from jsonb_array_elements(doc->'rows'->'qs_reactions') r join gh_migrate.account_map m on m.old_id = (r->>'account_id')::uuid and m.status = 'moved';
  insert into public.qs_agent_keys select (jsonb_populate_record(null::public.qs_agent_keys, r)).* from jsonb_array_elements(doc->'rows'->'qs_agent_keys') r;
  insert into public.qs_key_places select (jsonb_populate_record(null::public.qs_key_places, r)).* from jsonb_array_elements(doc->'rows'->'qs_key_places') r;
  insert into public.qs_ai_calls (id, account_id, action, model, credits, held_usd, cost_usd, tokens_in, tokens_out, status, reason, at, imported)
    select replace(r->>'id', '#', m.new_id::text), m.new_id, r->>'action', r->>'model', (r->>'credits')::int, (r->>'held_usd')::numeric, (r->>'cost_usd')::numeric, (r->>'tokens_in')::int, (r->>'tokens_out')::int, r->>'status', r->>'reason', (r->>'at')::timestamptz, true
    from jsonb_array_elements(doc->'rows'->'qs_ai_calls') r join gh_migrate.account_map m on m.old_id = (r->>'account_id')::uuid and m.status = 'moved';
  update public.qs_settings set ai_plans = array(select jsonb_array_elements_text(doc->'settings'->'ai_plans'));
  -- ตรวจทันที: ยอดหรือเนื้อหาไม่ตรงแม้ตารางเดียว ยกเลิกทั้งหมด
  got := gh_migrate.sums(); select coalesce(jsonb_object_agg(k, jsonb_build_object('source', doc->'sums'->k, 'target', got->k)), '{}') into bad from jsonb_object_keys(doc->'sums') k where doc->'sums'->k is distinct from got->k;
  if bad <> '{}' then raise exception 'ข้อมูลไม่ตรง: %', bad; end if;
  select jsonb_build_object('n', count(*), 'sum', md5(coalesce(string_agg(id || md5(spec::text), '' order by id), ''))) into tpl from public.qs_public_agents where account_id is null;
  report := jsonb_build_object('moved_accounts', (select count(*) from gh_migrate.account_map where status = 'moved'), 'held_accounts', (select count(*) from gh_migrate.account_map where status = 'held'), 'rows', (select jsonb_object_agg(k, got->k->'n') from jsonb_object_keys(got) k), 'links_not_moved', doc->'links_not_moved', 'templates_same', tpl = doc->'templates');
  insert into gh_migrate.runs (doc_md5, report) values (md5(doc::text), report); return report;
end $$;
-- ออกรหัสรับสิทธิ์: เก็บแค่ hash ที่เครื่องมือส่งมา
create or replace function gh_migrate.offer(p_new uuid, p_hash text) returns void language sql as $$ insert into public.qs_claims (token_hash, account_id, expires_at) select p_hash, new_id, now() + interval '7 days' from gh_migrate.account_map where new_id = p_new and status = 'moved' $$;
