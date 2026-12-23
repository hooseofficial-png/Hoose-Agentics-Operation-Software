-- Workspace ในหน้าจอ (eco_app_state) ↔ eco_workspaces · รันซ้ำได้ · ไม่ลบหรือแก้ข้อมูลเดิม
-- id ในหน้าจอซ้ำกันข้ามบัญชีได้ (เช่น home) จึงต้องจับคู่ด้วย บัญชี + id
create table if not exists eco_space_map (
  owner_id uuid not null references eco_accounts on delete cascade,
  space_id text not null check (space_id ~ '^[A-Za-z0-9_-]{1,40}$' and space_id !~ '^p_'),
  workspace_id text not null unique references eco_workspaces on delete cascade,
  how text not null check (how in ('only', 'new')),       -- only = บัญชีมีพื้นที่เดียวจึงใช้แถวเดิม · new = สร้างแถวใหม่
  created_at timestamptz not null default now(),
  removed_at timestamptz,                                  -- ลบ Workspace แล้ว ประวัติค่าใช้จ่ายยังอยู่
  primary key (owner_id, space_id)
);
alter table eco_space_map enable row level security;
-- เลขรุ่นของแต่ละ Workspace ในบัญชี · '@' = รุ่นของรายการ Workspace · ไม่มีเลข = รุ่น 1
alter table eco_app_state add column if not exists vers jsonb not null default '{}';
create index if not exists eco_ai_calls_ws on eco_ai_calls (workspace_id, at desc);

-- ลงทะเบียนและคืน id จริงของ Workspace · เรียกซ้ำได้ผลเดิม
create or replace function eco_space_register(p_owner uuid, p_space text, p_name text) returns text language plpgsql as $$
declare w text; n text := coalesce(nullif(left(trim(p_name), 60), ''), 'Workspace'); free text[];
begin
  perform pg_advisory_xact_lock(hashtext('eco_space:' || p_owner::text));
  update eco_space_map set removed_at = null where owner_id = p_owner and space_id = p_space returning workspace_id into w;
  if found then update eco_workspaces set name = n where id = w and name <> n; return w; end if;
  -- แถวที่สร้างไว้ตอนสมัคร: ใช้ต่อได้เฉพาะเมื่อบัญชีมีพื้นที่เดียว ไม่เดาว่าเป็นของพื้นที่ไหนเมื่อมีหลายพื้นที่
  select array_agg(id) into free from eco_workspaces x where x.owner_id = p_owner and not exists (select 1 from eco_space_map m where m.workspace_id = x.id);
  if cardinality(free) = 1 and not exists (select 1 from eco_space_map where owner_id = p_owner)
     and coalesce((select jsonb_array_length(data->'list') from eco_app_state where account_id = p_owner), 0) <= 1 then
    w := free[1]; update eco_workspaces set name = n where id = w;
    insert into eco_space_map (owner_id, space_id, workspace_id, how) values (p_owner, p_space, w, 'only'); return w;
  end if;
  w := 'ws_' || left(replace(gen_random_uuid()::text, '-', ''), 12);
  insert into eco_workspaces (id, name, owner_id) values (w, n, p_owner);
  insert into eco_members (workspace_id, account_id, role) values (w, p_owner, 'owner');
  insert into eco_space_map (owner_id, space_id, workspace_id, how) values (p_owner, p_space, w, 'new'); return w;
end $$;

-- ของที่มีอยู่แล้ว
select count(eco_space_register(s.account_id, l->>'id', l->>'name')) as registered
from eco_app_state s cross join lateral jsonb_array_elements(case when jsonb_typeof(s.data->'list') = 'array' then s.data->'list' else '[]' end) l
where l->>'id' ~ '^[A-Za-z0-9_-]{1,40}$' and l->>'id' !~ '^p_' and not exists (select 1 from eco_space_map m where m.owner_id = s.account_id and m.space_id = l->>'id');
