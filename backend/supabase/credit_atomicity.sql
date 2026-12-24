-- Additive credit lifecycle RPCs for Zyliad.
-- Re-runnable: functions use CREATE OR REPLACE, grants are idempotent.
-- Does not alter reserve_workspace_credits or append_workspace_credit.
-- service_role only. Apply in the SQL editor after core_schema.sql.
-- This file is not applied automatically and contains no secrets.

create or replace function public.capture_generation_credits(
  p_workspace_id uuid,
  p_generation_id uuid,
  p_reserved numeric,
  p_actual numeric
) returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance numeric;
  v_status text;
  v_generation_workspace uuid;
  v_reserved numeric;
  v_actual numeric;
  v_delta numeric;
  v_existing public.credit_ledger%rowtype;
  v_reserve public.credit_ledger%rowtype;
begin
  if p_workspace_id is null or p_generation_id is null then
    raise exception 'workspace_id and generation_id are required';
  end if;

  perform 1
  from public.workspaces w
  where w.id = p_workspace_id
  for update;
  if not found then
    raise exception 'workspace not found';
  end if;

  select g.workspace_id, g.status
    into v_generation_workspace, v_status
  from public.generations g
  where g.id = p_generation_id
  for update;
  if v_generation_workspace is distinct from p_workspace_id then
    raise exception 'generation does not belong to workspace';
  end if;

  select coalesce(sum(l.amount), 0)
    into v_balance
  from public.credit_ledger l
  where l.workspace_id = p_workspace_id;

  if v_status in ('cancelled', 'failed') then
    return v_balance;
  end if;

  if v_status is distinct from 'completed'
     and not exists (
       select 1
       from public.credit_ledger l
       where l.idempotency_key = 'capture-' || p_generation_id::text
     ) then
    return v_balance;
  end if;

  if exists (
    select 1
    from public.credit_ledger l
    where l.idempotency_key = 'refund-' || p_generation_id::text
  ) then
    return v_balance;
  end if;

  select *
    into v_reserve
  from public.credit_ledger l
  where l.idempotency_key = 'reserve-' || p_generation_id::text;
  if found then
    v_reserved := abs(v_reserve.amount);
  elsif p_reserved is not null and p_reserved > 0 then
    v_reserved := p_reserved;
  else
    v_reserved := 24;
  end if;

  if p_actual is not null and p_actual >= 0 then
    v_actual := p_actual;
  else
    v_actual := v_reserved;
  end if;

  select *
    into v_existing
  from public.credit_ledger l
  where l.idempotency_key = 'capture-' || p_generation_id::text;
  if found then
    if v_existing.workspace_id is distinct from p_workspace_id then
      raise exception 'idempotency_key already used';
    end if;
  else
    insert into public.credit_ledger (
      workspace_id,
      generation_id,
      entry_type,
      amount,
      balance_after,
      idempotency_key,
      metadata
    ) values (
      p_workspace_id,
      p_generation_id,
      'capture',
      0,
      v_balance,
      'capture-' || p_generation_id::text,
      jsonb_build_object('reserved', v_reserved, 'actual', v_actual)
    );
  end if;

  v_delta := v_reserved - v_actual;
  if v_delta <> 0 then
    select *
      into v_existing
    from public.credit_ledger l
    where l.idempotency_key = 'settle-' || p_generation_id::text;
    if found then
      if v_existing.workspace_id is distinct from p_workspace_id then
        raise exception 'idempotency_key already used';
      end if;
    else
      if v_balance + v_delta < 0 then
        raise exception 'insufficient credits';
      end if;
      v_balance := v_balance + v_delta;
      insert into public.credit_ledger (
        workspace_id,
        generation_id,
        entry_type,
        amount,
        balance_after,
        idempotency_key,
        metadata
      ) values (
        p_workspace_id,
        p_generation_id,
        case when v_delta > 0 then 'refund' else 'adjustment' end,
        v_delta,
        v_balance,
        'settle-' || p_generation_id::text,
        jsonb_build_object('reserved', v_reserved, 'actual', v_actual)
      );
    end if;
  end if;

  select coalesce(sum(l.amount), 0)
    into v_balance
  from public.credit_ledger l
  where l.workspace_id = p_workspace_id;
  return v_balance;
end;
$$;

revoke all on function public.capture_generation_credits(uuid, uuid, numeric, numeric)
  from public, anon, authenticated;
grant execute on function public.capture_generation_credits(uuid, uuid, numeric, numeric)
  to service_role;

create or replace function public.refund_generation_credits(
  p_workspace_id uuid,
  p_generation_id uuid,
  p_amount numeric
) returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance numeric;
  v_status text;
  v_generation_workspace uuid;
  v_amount numeric;
  v_existing public.credit_ledger%rowtype;
  v_reserve public.credit_ledger%rowtype;
begin
  if p_workspace_id is null or p_generation_id is null then
    raise exception 'workspace_id and generation_id are required';
  end if;

  perform 1
  from public.workspaces w
  where w.id = p_workspace_id
  for update;
  if not found then
    raise exception 'workspace not found';
  end if;

  select g.workspace_id, g.status
    into v_generation_workspace, v_status
  from public.generations g
  where g.id = p_generation_id
  for update;
  if v_generation_workspace is distinct from p_workspace_id then
    raise exception 'generation does not belong to workspace';
  end if;

  select coalesce(sum(l.amount), 0)
    into v_balance
  from public.credit_ledger l
  where l.workspace_id = p_workspace_id;

  if v_status = 'completed' then
    return v_balance;
  end if;

  if exists (
    select 1
    from public.credit_ledger l
    where l.idempotency_key in (
      'capture-' || p_generation_id::text,
      'settle-' || p_generation_id::text
    )
  ) then
    return v_balance;
  end if;

  select *
    into v_existing
  from public.credit_ledger l
  where l.idempotency_key = 'refund-' || p_generation_id::text;
  if found then
    if v_existing.workspace_id is distinct from p_workspace_id then
      raise exception 'idempotency_key already used';
    end if;
    return v_balance;
  end if;

  select *
    into v_reserve
  from public.credit_ledger l
  where l.idempotency_key = 'reserve-' || p_generation_id::text;
  if found then
    v_amount := abs(v_reserve.amount);
  else
    return v_balance;
  end if;

  if v_amount is null or v_amount <= 0 then
    return v_balance;
  end if;

  v_balance := v_balance + v_amount;

  insert into public.credit_ledger (
    workspace_id,
    generation_id,
    entry_type,
    amount,
    balance_after,
    idempotency_key,
    metadata
  ) values (
    p_workspace_id,
    p_generation_id,
    'refund',
    v_amount,
    v_balance,
    'refund-' || p_generation_id::text,
    jsonb_build_object('reserved', v_amount)
  );

  return v_balance;
end;
$$;

revoke all on function public.refund_generation_credits(uuid, uuid, numeric)
  from public, anon, authenticated;
grant execute on function public.refund_generation_credits(uuid, uuid, numeric)
  to service_role;
