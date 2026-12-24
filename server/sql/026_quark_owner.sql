-- Q-03: QUARK บอกสิทธิ์เจ้าของมาเองทุกคำขอ ไม่อ่านจาก eco_accounts.plan · eco_ai_begin เดิมคงไว้ไม่แตะ · รันซ้ำได้
-- ต่างจาก eco_ai_begin แค่ใช้ eff แทน a.plan ตอนตรวจและหัก credits · การหมดอายุของแพ็กเกจเดิมยังทำงานเหมือนเดิม
create or replace function eco_ai_begin_quark(p_id text, p_account uuid, p_workspace text, p_action text, p_model text, p_hold numeric, p_owner boolean)
returns text language plpgsql as $$
declare a eco_accounts; p eco_plans; x eco_ai_actions; s eco_ai_settings; used numeric; eff text;
begin
  perform pg_advisory_xact_lock(hashtext('eco_ai_budget'));
  if exists (select 1 from eco_ai_calls where id = p_id) then return 'duplicate'; end if;
  select * into s from eco_ai_settings;
  if not s.enabled then return 'off'; end if;
  select * into x from eco_ai_actions where id = p_action;
  if not found then return 'unknown_action'; end if;
  select * into a from eco_accounts where id = p_account for update;
  if not found then return 'no_account'; end if;
  if a.plan <> 'owner' and a.plan_until is not null and a.plan_until < now() then
    update eco_accounts set plan = 'free', credits_left = 0, plan_until = null where id = p_account returning * into a;
  end if;
  eff := case when p_owner then 'owner' when a.plan = 'owner' then 'free' else a.plan end;
  select * into p from eco_plans where id = eff;
  if x.needs_create and not p.can_create then return 'plan'; end if;
  if eff <> 'owner' and a.credits_left < x.credits then return 'credits'; end if;
  select coalesce(sum(coalesce(cost_usd, held_usd)), 0) into used from eco_ai_calls where at >= date_trunc('month', now());
  if used + p_hold > s.month_cap_usd then return 'budget'; end if;
  if eff <> 'owner' then update eco_accounts set credits_left = credits_left - x.credits where id = p_account; end if;
  insert into eco_ai_calls (id, account_id, workspace_id, action, model, credits, held_usd)
    values (p_id, p_account, p_workspace, p_action, p_model, case when eff = 'owner' then 0 else x.credits end, p_hold);
  return 'ok';
end $$;
