-- Zyliad jobs: atomic queued-job claim with generation/workspace checks.
-- Additive and safe to re-run. Does not drop tables or rewrite existing rows
-- except queued jobs that fail the claim predicates (those are marked failed).
-- Apply in the Supabase SQL editor after core_schema.sql.
-- This file contains no secrets, connection strings, or API keys.

create or replace function public.claim_queued_job(worker text)
returns setof public.jobs
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.jobs as job
  set status = 'failed',
      last_error = 'invalid job claim',
      locked_at = null,
      locked_by = null,
      updated_at = now()
  where job.status = 'queued'
    and (
      job.kind not in ('generation.run', 'generation.reassemble', 'shot.regenerate')
      or job.generation_id is null
      or job.workspace_id is null
      or not exists (
        select 1
        from public.generations g
        where g.id = job.generation_id
          and g.workspace_id = job.workspace_id
      )
    );

  return query
  update public.jobs as job
  set status = 'running',
      locked_at = now(),
      locked_by = worker,
      attempts = job.attempts + 1,
      updated_at = now()
  where job.id = (
    select queued.id
    from public.jobs as queued
    where queued.status = 'queued'
      and queued.kind in ('generation.run', 'generation.reassemble', 'shot.regenerate')
      and queued.generation_id is not null
      and queued.workspace_id is not null
      and exists (
        select 1
        from public.generations g
        where g.id = queued.generation_id
          and g.workspace_id = queued.workspace_id
      )
    order by queued.created_at
    limit 1
    for update skip locked
  )
  and job.status = 'queued'
  returning job.*;
end;
$$;

revoke all on function public.claim_queued_job(text) from public, anon, authenticated;
grant execute on function public.claim_queued_job(text) to service_role;
