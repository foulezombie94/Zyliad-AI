-- Zyliad editor: durable jobs, uploads, docs.
-- Apply in the Supabase SQL editor. Safe to re-run.

create table if not exists public.editor_uploads (
  id uuid primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null,
  kind text not null check (kind in ('video', 'image', 'audio')),
  mime text not null,
  filename text not null,
  ext text not null,
  size_bytes bigint not null check (size_bytes > 0),
  storage_path text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.editor_docs (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  key text not null,
  document jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, key)
);

create table if not exists public.editor_export_jobs (
  id uuid primary key,
  user_id uuid not null,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  generation_id uuid,
  project_id uuid,
  status text not null check (status in ('queued', 'running', 'cancel_requested', 'cancelled', 'failed', 'completed')),
  progress real not null default 0,
  elapsed_ms bigint not null default 0,
  error text,
  timeline jsonb not null,
  staged_sources jsonb not null default '[]'::jsonb,
  output_path text,
  asset_id uuid,
  duration_seconds double precision,
  attempts integer not null default 0,
  max_attempts integer not null default 2,
  locked_at timestamptz,
  locked_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);

create index if not exists editor_uploads_workspace_id_idx on public.editor_uploads (workspace_id);
create index if not exists editor_uploads_user_id_idx on public.editor_uploads (user_id);
create index if not exists editor_export_jobs_workspace_id_idx on public.editor_export_jobs (workspace_id);
create index if not exists editor_export_jobs_user_id_idx on public.editor_export_jobs (user_id);
create index if not exists editor_export_jobs_queued_idx
  on public.editor_export_jobs (created_at)
  where status = 'queued';

create unique index if not exists editor_export_jobs_one_active_per_user
  on public.editor_export_jobs (user_id)
  where status in ('queued', 'running', 'cancel_requested');

alter table public.editor_uploads enable row level security;
alter table public.editor_docs enable row level security;
alter table public.editor_export_jobs enable row level security;

drop policy if exists editor_uploads_owner on public.editor_uploads;
drop policy if exists editor_uploads_select on public.editor_uploads;
create policy editor_uploads_select on public.editor_uploads
  for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists editor_docs_owner on public.editor_docs;
drop policy if exists editor_docs_select on public.editor_docs;
create policy editor_docs_select on public.editor_docs
  for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists editor_export_jobs_select on public.editor_export_jobs;
create policy editor_export_jobs_select on public.editor_export_jobs
  for select to authenticated
  using (user_id = (select auth.uid()) and is_workspace_member(workspace_id));

drop policy if exists editor_export_jobs_insert on public.editor_export_jobs;
drop policy if exists editor_export_jobs_update on public.editor_export_jobs;

revoke all on public.editor_uploads from authenticated;
grant select on public.editor_uploads to authenticated;
grant select, insert, update, delete on public.editor_uploads to service_role;

revoke all on public.editor_docs from authenticated;
grant select on public.editor_docs to authenticated;
grant select, insert, update, delete on public.editor_docs to service_role;

revoke all on public.editor_export_jobs from authenticated;
grant select on public.editor_export_jobs to authenticated;
grant select, insert, update, delete on public.editor_export_jobs to service_role;

create or replace function public.claim_editor_export_job(worker text)
returns setof public.editor_export_jobs
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.editor_export_jobs
  set status = 'queued',
      locked_at = null,
      locked_by = null,
      updated_at = now()
  where status in ('running', 'cancel_requested')
    and locked_at is not null
    and locked_at < now() - interval '12 minutes';

  update public.editor_export_jobs as job
  set status = 'failed',
      error = 'Export inaccessible.',
      finished_at = now(),
      locked_at = null,
      locked_by = null,
      updated_at = now()
  where job.status = 'queued'
    and (
      not exists (
        select 1
        from public.workspace_members m
        where m.workspace_id = job.workspace_id
          and m.user_id = job.user_id
      )
      or (
        job.generation_id is not null
        and not exists (
          select 1
          from public.generations g
          where g.id = job.generation_id
            and g.workspace_id = job.workspace_id
        )
      )
      or (
        job.project_id is not null
        and not exists (
          select 1
          from public.projects p
          where p.id = job.project_id
            and p.workspace_id = job.workspace_id
        )
      )
    );

  return query
  update public.editor_export_jobs as job
  set status = 'running',
      locked_at = now(),
      locked_by = worker,
      started_at = coalesce(job.started_at, now()),
      attempts = job.attempts + 1,
      updated_at = now()
  where job.id = (
    select queued.id
    from public.editor_export_jobs as queued
    where queued.status = 'queued'
      and exists (
        select 1
        from public.workspace_members m
        where m.workspace_id = queued.workspace_id
          and m.user_id = queued.user_id
      )
      and (
        queued.generation_id is null
        or exists (
          select 1
          from public.generations g
          where g.id = queued.generation_id
            and g.workspace_id = queued.workspace_id
        )
      )
      and (
        queued.project_id is null
        or exists (
          select 1
          from public.projects p
          where p.id = queued.project_id
            and p.workspace_id = queued.workspace_id
        )
      )
    order by queued.created_at
    limit 1
    for update skip locked
  )
  and job.status = 'queued'
  returning job.*;
end;
$$;

revoke all on function public.claim_editor_export_job(text) from public, anon, authenticated;
grant execute on function public.claim_editor_export_job(text) to service_role;

create or replace function public.claim_own_editor_export_job(job uuid)
returns setof public.editor_export_jobs
language plpgsql
security invoker
set search_path = public
as $$
begin
  return query
  update public.editor_export_jobs as row
  set status = 'running',
      locked_at = now(),
      locked_by = 'api-user',
      started_at = coalesce(row.started_at, now()),
      attempts = row.attempts + 1,
      updated_at = now()
  where row.id = job
    and row.user_id = (select auth.uid())
    and row.status = 'queued'
  returning row.*;
end;
$$;

revoke all on function public.claim_own_editor_export_job(uuid) from public, anon, authenticated;
grant execute on function public.claim_own_editor_export_job(uuid) to service_role;

insert into storage.buckets (id, name, public, file_size_limit)
values ('editor', 'editor', false, 83886080)
on conflict (id) do update
set public = false,
    file_size_limit = 83886080;

drop policy if exists editor_storage_owner on storage.objects;
drop policy if exists editor_storage_insert on storage.objects;
drop policy if exists editor_storage_update on storage.objects;
drop policy if exists editor_storage_delete on storage.objects;

create policy editor_storage_owner on storage.objects
  for select to authenticated
  using (
    bucket_id = 'editor'
    and exists (
      select 1
      from public.workspaces w
      where w.id::text = (storage.foldername(storage.objects.name))[1]
        and is_workspace_member(w.id)
    )
  );

create policy editor_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'editor'
    and exists (
      select 1
      from public.workspaces w
      where w.id::text = (storage.foldername(storage.objects.name))[1]
        and is_workspace_editor(w.id)
    )
  );

create policy editor_storage_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'editor'
    and exists (
      select 1
      from public.workspaces w
      where w.id::text = (storage.foldername(storage.objects.name))[1]
        and is_workspace_editor(w.id)
    )
  )
  with check (
    bucket_id = 'editor'
    and exists (
      select 1
      from public.workspaces w
      where w.id::text = (storage.foldername(storage.objects.name))[1]
        and is_workspace_editor(w.id)
    )
  );

create policy editor_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'editor'
    and exists (
      select 1
      from public.workspaces w
      where w.id::text = (storage.foldername(storage.objects.name))[1]
        and is_workspace_editor(w.id)
    )
  );
