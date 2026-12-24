-- Additive editor upload quota reservation.
-- Limits stay at 80 files and 512 MiB per workspace.
-- Safe to re-run. Do not apply automatically; apply in the SQL editor when ready.
-- Multi-instance API processes need this reservation. A single process can
-- serialize with in-memory locks, but that does not coordinate across instances.

create table if not exists public.editor_upload_reservations (
  id uuid primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null,
  size_bytes bigint not null check (size_bytes > 0),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '15 minutes')
);

create index if not exists editor_upload_reservations_workspace_id_idx
  on public.editor_upload_reservations (workspace_id);

create index if not exists editor_upload_reservations_expires_at_idx
  on public.editor_upload_reservations (expires_at);

alter table public.editor_upload_reservations enable row level security;

revoke all on public.editor_upload_reservations from authenticated;
grant select, insert, update, delete on public.editor_upload_reservations to service_role;

create or replace function public.reserve_editor_upload_quota(
  p_workspace_id uuid,
  p_reservation_id uuid,
  p_user_id uuid,
  p_size_bytes bigint
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_bytes bigint;
  v_max_files constant integer := 80;
  v_max_bytes constant bigint := 512 * 1024 * 1024;
begin
  if p_workspace_id is null or p_reservation_id is null or p_user_id is null then
    raise exception 'workspace_id, reservation_id, and user_id are required';
  end if;
  if p_size_bytes is null or p_size_bytes <= 0 then
    raise exception 'size_bytes must be positive';
  end if;

  perform 1
  from public.workspaces w
  where w.id = p_workspace_id
  for update;
  if not found then
    raise exception 'workspace not found';
  end if;

  delete from public.editor_upload_reservations
  where expires_at <= now();

  if exists (
    select 1
    from public.editor_upload_reservations r
    where r.id = p_reservation_id
  ) then
    return true;
  end if;

  select
    coalesce((
      select count(*)::integer
      from public.editor_uploads u
      where u.workspace_id = p_workspace_id
    ), 0)
    + coalesce((
      select count(*)::integer
      from public.editor_upload_reservations r
      where r.workspace_id = p_workspace_id
    ), 0),
    coalesce((
      select sum(u.size_bytes)
      from public.editor_uploads u
      where u.workspace_id = p_workspace_id
    ), 0)
    + coalesce((
      select sum(r.size_bytes)
      from public.editor_upload_reservations r
      where r.workspace_id = p_workspace_id
    ), 0)
  into v_count, v_bytes;

  if v_count >= v_max_files then
    raise exception 'upload file quota reached';
  end if;
  if v_bytes + p_size_bytes > v_max_bytes then
    raise exception 'upload storage quota reached';
  end if;

  insert into public.editor_upload_reservations (
    id, workspace_id, user_id, size_bytes
  ) values (
    p_reservation_id, p_workspace_id, p_user_id, p_size_bytes
  );
  return true;
end;
$$;

revoke all on function public.reserve_editor_upload_quota(uuid, uuid, uuid, bigint)
  from public, anon, authenticated;
grant execute on function public.reserve_editor_upload_quota(uuid, uuid, uuid, bigint)
  to service_role;

create or replace function public.release_editor_upload_quota(
  p_reservation_id uuid
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_reservation_id is null then
    raise exception 'reservation_id is required';
  end if;
  delete from public.editor_upload_reservations
  where id = p_reservation_id;
end;
$$;

revoke all on function public.release_editor_upload_quota(uuid)
  from public, anon, authenticated;
grant execute on function public.release_editor_upload_quota(uuid)
  to service_role;
