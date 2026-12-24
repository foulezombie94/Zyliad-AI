-- Additive, re-runnable webhook processing columns.
-- Safe to apply after core_schema.sql. Does not drop objects or rewrite data
-- except to backfill webhook_events.status from processed_at.
--
-- Apply separately. This file is not executed by the API.
-- Do not treat this snapshot as already applied on a live project.

alter table public.webhook_events
  add column if not exists status text;

-- Default first so concurrent inserts during apply cannot leave status NULL
-- before SET NOT NULL.
alter table public.webhook_events
  alter column status set default 'processing';

update public.webhook_events
   set status = case
     when processed_at is not null then 'processed'
     else 'processing'
   end
 where status is null
    or status not in ('processing', 'processed');

alter table public.webhook_events
  alter column status set not null;

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'webhook_events_status_check'
       and conrelid = 'public.webhook_events'::regclass
  ) then
    alter table public.webhook_events
      add constraint webhook_events_status_check
      check (status = any (array['processing'::text, 'processed'::text]));
  end if;
end;
$$;

update public.webhook_events
   set status = 'processed'
 where processed_at is not null
   and status is distinct from 'processed';
