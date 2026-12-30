-- Zyliad core schema snapshot.
-- Reconstructs the live public schema (plus core storage buckets) as of 2026-12-24.
-- Apply in the Supabase SQL editor. Safe to re-run on a database that already
-- has these objects: tables/indexes use IF NOT EXISTS, functions use CREATE OR
-- REPLACE, and policies are dropped then recreated.
--
-- Editor tables, editor RPCs, and the editor storage bucket live in
-- editor_schema.sql. Apply this file first, then editor_schema.sql.
--
-- This file contains no secrets, connection strings, or API keys.
-- Do not apply it to production unless you intend to reconcile grants/policies
-- with this snapshot. CREATE TABLE IF NOT EXISTS does not add missing columns
-- to tables that already exist.

-- ---------------------------------------------------------------------------
-- Helper: add a named constraint only when it is missing.
-- PostgreSQL has no ADD CONSTRAINT IF NOT EXISTS.
-- ---------------------------------------------------------------------------

create or replace function pg_temp.add_constraint_if_missing(
  p_table regclass,
  p_name text,
  p_def text
) returns void
language plpgsql
as $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = p_name
      and conrelid = p_table
  ) then
    execute format('alter table %s add constraint %I %s', p_table, p_name, p_def);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- Circular FKs (projects.cover_asset_id, generations.output_asset_id) are added
-- after assets exists.
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role = any (array['owner'::text, 'editor'::text, 'viewer'::text])),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete restrict,
  title text not null,
  prompt text not null default ''::text,
  format text not null default 'vertical'::text
    check (format = any (array['vertical'::text, 'horizontal'::text, 'square'::text])),
  duration_seconds integer not null default 30
    check (duration_seconds >= 8 and duration_seconds <= 180),
  status text not null default 'draft'::text
    check (status = any (array['draft'::text, 'generating'::text, 'ready'::text, 'failed'::text])),
  cover_asset_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.generations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete restrict,
  status text not null default 'queued'::text
    check (status = any (array[
      'queued'::text, 'planning'::text, 'writing'::text, 'story_review'::text,
      'storyboarding'::text, 'generating_assets'::text, 'generating_video'::text,
      'quality_check'::text, 'audio_processing'::text, 'assembling'::text,
      'exporting'::text, 'completed'::text, 'failed'::text, 'cancelled'::text
    ])),
  current_step text,
  progress_completed integer not null default 0,
  progress_total integer not null default 0,
  error_message text,
  prompt text not null,
  story jsonb,
  storyboard jsonb,
  production_plan jsonb,
  estimated_credits numeric,
  reserved_credits numeric,
  actual_credits numeric,
  output_asset_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  generation_id uuid references public.generations (id) on delete set null,
  shot_id text,
  kind text not null
    check (kind = any (array[
      'image'::text, 'video'::text, 'audio'::text, 'music'::text,
      'sfx'::text, 'export'::text, 'reference'::text, 'subtitle'::text
    ])),
  role text not null default 'source'::text
    check (role = any (array['source'::text, 'temporary'::text, 'export'::text])),
  storage_provider text not null default 'local'::text
    check (storage_provider = any (array['local'::text, 'r2'::text, 'supabase'::text])),
  storage_key text not null
    check (
      char_length(storage_key) > 0
      and position('..' in storage_key) = 0
      and left(storage_key, 1) <> '/'
      and left(storage_key, 1) <> '\'
      and storage_key !~ '^[A-Za-z]:'
    ),
  mime_type text,
  byte_size bigint,
  duration_ms integer,
  width integer,
  height integer,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

select pg_temp.add_constraint_if_missing(
  'public.projects'::regclass,
  'projects_cover_asset_id_fkey',
  'foreign key (cover_asset_id) references public.assets (id) on delete set null'
);

select pg_temp.add_constraint_if_missing(
  'public.generations'::regclass,
  'generations_output_asset_id_fkey',
  'foreign key (output_asset_id) references public.assets (id) on delete set null'
);

create table if not exists public.characters (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  generation_id uuid references public.generations (id) on delete set null,
  name text not null,
  identity jsonb not null default '{}'::jsonb,
  appearance jsonb not null default '{}'::jsonb,
  voice jsonb not null default '{}'::jsonb,
  reference_asset_id uuid references public.assets (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.provider_jobs (
  id uuid primary key default gen_random_uuid(),
  generation_id uuid not null references public.generations (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  shot_id text,
  provider text not null,
  category text not null
    check (category = any (array[
      'llm'::text, 'image'::text, 'video'::text, 'audio'::text,
      'lipsync'::text, 'music'::text, 'sfx'::text
    ])),
  external_job_id text,
  status text not null default 'queued'::text
    check (status = any (array[
      'queued'::text, 'submitted'::text, 'processing'::text, 'succeeded'::text,
      'failed'::text, 'cancelled'::text, 'unknown'::text
    ])),
  request_payload jsonb not null default '{}'::jsonb,
  response_payload jsonb,
  webhook_event_id text,
  cost_usd numeric,
  attempt integer not null default 1,
  submitted_at timestamptz,
  completed_at timestamptz,
  last_checked_at timestamptz,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  generation_id uuid references public.generations (id) on delete set null,
  entry_type text not null
    check (entry_type = any (array[
      'grant'::text, 'reserve'::text, 'capture'::text,
      'refund'::text, 'purchase'::text, 'adjustment'::text
    ])),
  amount numeric not null,
  balance_after numeric not null,
  idempotency_key text not null unique,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.timelines (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  generation_id uuid not null references public.generations (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  version integer not null default 1,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (generation_id, version)
);

create table if not exists public.outbox_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  generation_id uuid references public.generations (id) on delete cascade,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  workspace_id uuid references public.workspaces (id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  generation_id uuid references public.generations (id) on delete cascade,
  workspace_id uuid references public.workspaces (id) on delete cascade,
  kind text not null,
  status text not null default 'queued'::text
    check (status = any (array[
      'queued'::text, 'running'::text, 'succeeded'::text, 'failed'::text, 'cancelled'::text
    ])),
  payload jsonb not null default '{}'::jsonb,
  attempts integer not null default 0,
  max_attempts integer not null default 2,
  run_at timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  last_error text,
  idempotency_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  payload jsonb not null,
  status text not null default 'processing'::text
    check (status = any (array['processing'::text, 'processed'::text])),
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (provider, event_id)
);

-- CREATE TABLE IF NOT EXISTS does not add columns to a table that already exists.
alter table public.webhook_events
  add column if not exists status text not null default 'processing'::text;

create table if not exists public.series (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by uuid not null references public.profiles (id),
  title text not null,
  logline text not null default ''::text,
  theme text not null default 'realistic'::text
    check (theme = any (array[
      'fruit'::text, 'anime'::text, 'horror'::text, 'clay'::text, 'animals'::text,
      'realistic'::text, 'objects'::text, 'micro-drama'::text, 'pov'::text,
      'vlog'::text, 'explainer'::text, 'custom'::text
    ])),
  custom_style text,
  format text not null default 'vertical'::text
    check (format = any (array['vertical'::text, 'horizontal'::text, 'square'::text])),
  status text not null default 'draft'::text
    check (status = any (array['draft'::text, 'in_progress'::text, 'completed'::text])),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  image_model text not null default 'nano-banana'::text,
  video_model text not null default 'veo-31-fast'::text,
  subtitles boolean not null default true,
  music boolean not null default true
);

create table if not exists public.series_characters (
  series_id uuid not null references public.series (id) on delete cascade,
  character_id uuid not null references public.characters (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  role text not null default ''::text,
  created_at timestamptz not null default now(),
  primary key (series_id, character_id)
);

create table if not exists public.episodes (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null references public.series (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by uuid not null references public.profiles (id),
  number integer not null check (number >= 1),
  title text not null,
  prompt text not null default ''::text,
  script text not null default ''::text,
  summary text not null default ''::text,
  status text not null default 'draft'::text
    check (status = any (array[
      'draft'::text, 'ready'::text, 'generating'::text, 'completed'::text, 'failed'::text
    ])),
  project_id uuid references public.projects (id) on delete set null,
  generation_id uuid references public.generations (id) on delete set null,
  story jsonb,
  storyboard jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (series_id, number)
);

create table if not exists public.episode_scenes (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  scene_number integer not null check (scene_number >= 1),
  title text not null default ''::text,
  setting text not null default ''::text,
  action text not null default ''::text,
  dialogue text not null default ''::text,
  unique (episode_id, scene_number)
);

create table if not exists public.series_memory (
  series_id uuid primary key references public.series (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  summary text not null default ''::text,
  events jsonb not null default '[]'::jsonb,
  relationships jsonb not null default '[]'::jsonb,
  locations jsonb not null default '[]'::jsonb,
  unresolved jsonb not null default '[]'::jsonb,
  character_arcs jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- Re-assert named checks/uniques/FKs when tables already existed without them.
select pg_temp.add_constraint_if_missing('public.profiles'::regclass, 'profiles_id_fkey',
  'foreign key (id) references auth.users (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.workspaces'::regclass, 'workspaces_owner_id_fkey',
  'foreign key (owner_id) references public.profiles (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.workspace_members'::regclass, 'workspace_members_role_check',
  'check (role = any (array[''owner''::text, ''editor''::text, ''viewer''::text]))');
select pg_temp.add_constraint_if_missing('public.workspace_members'::regclass, 'workspace_members_user_id_fkey',
  'foreign key (user_id) references public.profiles (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.workspace_members'::regclass, 'workspace_members_workspace_id_fkey',
  'foreign key (workspace_id) references public.workspaces (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.projects'::regclass, 'projects_duration_seconds_check',
  'check (duration_seconds >= 8 and duration_seconds <= 180)');
select pg_temp.add_constraint_if_missing('public.projects'::regclass, 'projects_format_check',
  'check (format = any (array[''vertical''::text, ''horizontal''::text, ''square''::text]))');
select pg_temp.add_constraint_if_missing('public.projects'::regclass, 'projects_status_check',
  'check (status = any (array[''draft''::text, ''generating''::text, ''ready''::text, ''failed''::text]))');
select pg_temp.add_constraint_if_missing('public.projects'::regclass, 'projects_created_by_fkey',
  'foreign key (created_by) references public.profiles (id) on delete restrict');
select pg_temp.add_constraint_if_missing('public.projects'::regclass, 'projects_workspace_id_fkey',
  'foreign key (workspace_id) references public.workspaces (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.generations'::regclass, 'generations_status_check',
  'check (status = any (array[''queued''::text, ''planning''::text, ''writing''::text, ''story_review''::text, ''storyboarding''::text, ''generating_assets''::text, ''generating_video''::text, ''quality_check''::text, ''audio_processing''::text, ''assembling''::text, ''exporting''::text, ''completed''::text, ''failed''::text, ''cancelled''::text]))');
select pg_temp.add_constraint_if_missing('public.generations'::regclass, 'generations_created_by_fkey',
  'foreign key (created_by) references public.profiles (id) on delete restrict');
select pg_temp.add_constraint_if_missing('public.generations'::regclass, 'generations_project_id_fkey',
  'foreign key (project_id) references public.projects (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.generations'::regclass, 'generations_workspace_id_fkey',
  'foreign key (workspace_id) references public.workspaces (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.assets'::regclass, 'assets_kind_check',
  'check (kind = any (array[''image''::text, ''video''::text, ''audio''::text, ''music''::text, ''sfx''::text, ''export''::text, ''reference''::text, ''subtitle''::text]))');
select pg_temp.add_constraint_if_missing('public.assets'::regclass, 'assets_role_check',
  'check (role = any (array[''source''::text, ''temporary''::text, ''export''::text]))');
select pg_temp.add_constraint_if_missing('public.assets'::regclass, 'assets_storage_provider_check',
  'check (storage_provider = any (array[''local''::text, ''r2''::text, ''supabase''::text]))');
select pg_temp.add_constraint_if_missing('public.assets'::regclass, 'assets_generation_id_fkey',
  'foreign key (generation_id) references public.generations (id) on delete set null');
select pg_temp.add_constraint_if_missing('public.assets'::regclass, 'assets_project_id_fkey',
  'foreign key (project_id) references public.projects (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.assets'::regclass, 'assets_workspace_id_fkey',
  'foreign key (workspace_id) references public.workspaces (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.assets'::regclass, 'assets_storage_key_check',
  'check (char_length(storage_key) > 0 and position(''..'' in storage_key) = 0 and left(storage_key, 1) <> ''/'' and left(storage_key, 1) <> ''\'' and storage_key !~ ''^[A-Za-z]:'')');
select pg_temp.add_constraint_if_missing('public.characters'::regclass, 'characters_generation_id_fkey',
  'foreign key (generation_id) references public.generations (id) on delete set null');
select pg_temp.add_constraint_if_missing('public.characters'::regclass, 'characters_project_id_fkey',
  'foreign key (project_id) references public.projects (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.characters'::regclass, 'characters_reference_asset_id_fkey',
  'foreign key (reference_asset_id) references public.assets (id) on delete set null');
select pg_temp.add_constraint_if_missing('public.characters'::regclass, 'characters_workspace_id_fkey',
  'foreign key (workspace_id) references public.workspaces (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.provider_jobs'::regclass, 'provider_jobs_category_check',
  'check (category = any (array[''llm''::text, ''image''::text, ''video''::text, ''audio''::text, ''lipsync''::text, ''music''::text, ''sfx''::text]))');
select pg_temp.add_constraint_if_missing('public.provider_jobs'::regclass, 'provider_jobs_status_check',
  'check (status = any (array[''queued''::text, ''submitted''::text, ''processing''::text, ''succeeded''::text, ''failed''::text, ''cancelled''::text, ''unknown''::text]))');
select pg_temp.add_constraint_if_missing('public.provider_jobs'::regclass, 'provider_jobs_generation_id_fkey',
  'foreign key (generation_id) references public.generations (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.provider_jobs'::regclass, 'provider_jobs_workspace_id_fkey',
  'foreign key (workspace_id) references public.workspaces (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.credit_ledger'::regclass, 'credit_ledger_entry_type_check',
  'check (entry_type = any (array[''grant''::text, ''reserve''::text, ''capture''::text, ''refund''::text, ''purchase''::text, ''adjustment''::text]))');
select pg_temp.add_constraint_if_missing('public.credit_ledger'::regclass, 'credit_ledger_generation_id_fkey',
  'foreign key (generation_id) references public.generations (id) on delete set null');
select pg_temp.add_constraint_if_missing('public.credit_ledger'::regclass, 'credit_ledger_workspace_id_fkey',
  'foreign key (workspace_id) references public.workspaces (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.credit_ledger'::regclass, 'credit_ledger_idempotency_key_key',
  'unique (idempotency_key)');
select pg_temp.add_constraint_if_missing('public.timelines'::regclass, 'timelines_generation_id_fkey',
  'foreign key (generation_id) references public.generations (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.timelines'::regclass, 'timelines_project_id_fkey',
  'foreign key (project_id) references public.projects (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.timelines'::regclass, 'timelines_workspace_id_fkey',
  'foreign key (workspace_id) references public.workspaces (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.timelines'::regclass, 'timelines_generation_id_version_key',
  'unique (generation_id, version)');
select pg_temp.add_constraint_if_missing('public.outbox_events'::regclass, 'outbox_events_generation_id_fkey',
  'foreign key (generation_id) references public.generations (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.outbox_events'::regclass, 'outbox_events_workspace_id_fkey',
  'foreign key (workspace_id) references public.workspaces (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.notifications'::regclass, 'notifications_user_id_fkey',
  'foreign key (user_id) references public.profiles (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.notifications'::regclass, 'notifications_workspace_id_fkey',
  'foreign key (workspace_id) references public.workspaces (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.jobs'::regclass, 'jobs_status_check',
  'check (status = any (array[''queued''::text, ''running''::text, ''succeeded''::text, ''failed''::text, ''cancelled''::text]))');
select pg_temp.add_constraint_if_missing('public.jobs'::regclass, 'jobs_generation_id_fkey',
  'foreign key (generation_id) references public.generations (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.jobs'::regclass, 'jobs_workspace_id_fkey',
  'foreign key (workspace_id) references public.workspaces (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.jobs'::regclass, 'jobs_idempotency_key_key',
  'unique (idempotency_key)');
select pg_temp.add_constraint_if_missing('public.webhook_events'::regclass, 'webhook_events_provider_event_id_key',
  'unique (provider, event_id)');
select pg_temp.add_constraint_if_missing('public.webhook_events'::regclass, 'webhook_events_status_check',
  'check (status = any (array[''processing''::text, ''processed''::text]))');
select pg_temp.add_constraint_if_missing('public.series'::regclass, 'series_format_check',
  'check (format = any (array[''vertical''::text, ''horizontal''::text, ''square''::text]))');
select pg_temp.add_constraint_if_missing('public.series'::regclass, 'series_status_check',
  'check (status = any (array[''draft''::text, ''in_progress''::text, ''completed''::text]))');
select pg_temp.add_constraint_if_missing('public.series'::regclass, 'series_theme_check',
  'check (theme = any (array[''fruit''::text, ''anime''::text, ''horror''::text, ''clay''::text, ''animals''::text, ''realistic''::text, ''objects''::text, ''micro-drama''::text, ''pov''::text, ''vlog''::text, ''explainer''::text, ''custom''::text]))');
select pg_temp.add_constraint_if_missing('public.series'::regclass, 'series_created_by_fkey',
  'foreign key (created_by) references public.profiles (id)');
select pg_temp.add_constraint_if_missing('public.series'::regclass, 'series_workspace_id_fkey',
  'foreign key (workspace_id) references public.workspaces (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.series_characters'::regclass, 'series_characters_character_id_fkey',
  'foreign key (character_id) references public.characters (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.series_characters'::regclass, 'series_characters_series_id_fkey',
  'foreign key (series_id) references public.series (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.series_characters'::regclass, 'series_characters_workspace_id_fkey',
  'foreign key (workspace_id) references public.workspaces (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.episodes'::regclass, 'episodes_number_check',
  'check (number >= 1)');
select pg_temp.add_constraint_if_missing('public.episodes'::regclass, 'episodes_status_check',
  'check (status = any (array[''draft''::text, ''ready''::text, ''generating''::text, ''completed''::text, ''failed''::text]))');
select pg_temp.add_constraint_if_missing('public.episodes'::regclass, 'episodes_created_by_fkey',
  'foreign key (created_by) references public.profiles (id)');
select pg_temp.add_constraint_if_missing('public.episodes'::regclass, 'episodes_generation_id_fkey',
  'foreign key (generation_id) references public.generations (id) on delete set null');
select pg_temp.add_constraint_if_missing('public.episodes'::regclass, 'episodes_project_id_fkey',
  'foreign key (project_id) references public.projects (id) on delete set null');
select pg_temp.add_constraint_if_missing('public.episodes'::regclass, 'episodes_series_id_fkey',
  'foreign key (series_id) references public.series (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.episodes'::regclass, 'episodes_workspace_id_fkey',
  'foreign key (workspace_id) references public.workspaces (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.episodes'::regclass, 'episodes_series_id_number_key',
  'unique (series_id, number)');
select pg_temp.add_constraint_if_missing('public.episode_scenes'::regclass, 'episode_scenes_scene_number_check',
  'check (scene_number >= 1)');
select pg_temp.add_constraint_if_missing('public.episode_scenes'::regclass, 'episode_scenes_episode_id_fkey',
  'foreign key (episode_id) references public.episodes (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.episode_scenes'::regclass, 'episode_scenes_workspace_id_fkey',
  'foreign key (workspace_id) references public.workspaces (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.episode_scenes'::regclass, 'episode_scenes_episode_id_scene_number_key',
  'unique (episode_id, scene_number)');
select pg_temp.add_constraint_if_missing('public.series_memory'::regclass, 'series_memory_series_id_fkey',
  'foreign key (series_id) references public.series (id) on delete cascade');
select pg_temp.add_constraint_if_missing('public.series_memory'::regclass, 'series_memory_workspace_id_fkey',
  'foreign key (workspace_id) references public.workspaces (id) on delete cascade');

-- ---------------------------------------------------------------------------
-- Indexes (primary-key indexes are created with the tables)
-- ---------------------------------------------------------------------------

create index if not exists workspaces_owner_id_idx on public.workspaces (owner_id);
create index if not exists workspace_members_user_id_idx on public.workspace_members (user_id);

create index if not exists projects_cover_asset_id_idx on public.projects (cover_asset_id);
create index if not exists projects_created_by_idx on public.projects (created_by);
create index if not exists projects_workspace_id_idx on public.projects (workspace_id);
create index if not exists projects_workspace_updated_idx on public.projects (workspace_id, updated_at desc);

create index if not exists generations_created_by_idx on public.generations (created_by);
create index if not exists generations_output_asset_id_idx on public.generations (output_asset_id);
create index if not exists generations_project_id_idx on public.generations (project_id);
create index if not exists generations_status_updated_idx on public.generations (status, updated_at);
create index if not exists generations_workspace_id_idx on public.generations (workspace_id);

create index if not exists assets_generation_id_idx on public.assets (generation_id);
create index if not exists assets_project_id_idx on public.assets (project_id);
create index if not exists assets_shot_id_idx on public.assets (generation_id, shot_id);
create index if not exists assets_workspace_id_idx on public.assets (workspace_id);

create index if not exists characters_generation_id_idx on public.characters (generation_id);
create index if not exists characters_project_id_idx on public.characters (project_id);
create index if not exists characters_reference_asset_id_idx on public.characters (reference_asset_id);
create index if not exists characters_workspace_id_idx on public.characters (workspace_id);

create unique index if not exists provider_jobs_external_uidx
  on public.provider_jobs (provider, external_job_id)
  where external_job_id is not null;
create index if not exists provider_jobs_generation_id_idx on public.provider_jobs (generation_id);
create index if not exists provider_jobs_status_checked_idx on public.provider_jobs (status, last_checked_at);
create unique index if not exists provider_jobs_webhook_event_uidx
  on public.provider_jobs (provider, webhook_event_id)
  where webhook_event_id is not null;
create index if not exists provider_jobs_workspace_id_idx on public.provider_jobs (workspace_id);

create index if not exists credit_ledger_generation_id_idx on public.credit_ledger (generation_id);
create index if not exists credit_ledger_workspace_id_idx on public.credit_ledger (workspace_id, created_at desc);

create index if not exists timelines_project_id_idx on public.timelines (project_id);
create index if not exists timelines_workspace_id_idx on public.timelines (workspace_id);

create index if not exists outbox_events_generation_id_idx on public.outbox_events (generation_id);
create index if not exists outbox_events_unpublished_idx
  on public.outbox_events (created_at)
  where published_at is null;
create index if not exists outbox_events_workspace_id_idx on public.outbox_events (workspace_id);

create index if not exists notifications_user_id_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_workspace_id_idx on public.notifications (workspace_id);

create index if not exists jobs_claim_idx
  on public.jobs (status, run_at)
  where status = 'queued';
create index if not exists jobs_generation_id_idx on public.jobs (generation_id);
create index if not exists jobs_workspace_id_idx on public.jobs (workspace_id);

create index if not exists series_created_by_idx on public.series (created_by);
create index if not exists series_workspace_id_idx on public.series (workspace_id);

create index if not exists series_characters_character_id_idx on public.series_characters (character_id);
create index if not exists series_characters_workspace_id_idx on public.series_characters (workspace_id);

create index if not exists episodes_created_by_idx on public.episodes (created_by);
create index if not exists episodes_generation_id_idx on public.episodes (generation_id);
create index if not exists episodes_project_id_idx on public.episodes (project_id);
create index if not exists episodes_series_id_idx on public.episodes (series_id);
create index if not exists episodes_workspace_id_idx on public.episodes (workspace_id);

create index if not exists episode_scenes_episode_id_idx on public.episode_scenes (episode_id);
create index if not exists episode_scenes_workspace_id_idx on public.episode_scenes (workspace_id);

create index if not exists series_memory_workspace_id_idx on public.series_memory (workspace_id);

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

create or replace function public.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = p_workspace_id
      and m.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public, anon;
grant execute on function public.is_workspace_member(uuid) to authenticated, service_role;

-- Write access: workspace role must be owner or editor. Viewers stay read-only.
create or replace function public.is_workspace_editor(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = p_workspace_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'editor')
  );
$$;

revoke all on function public.is_workspace_editor(uuid) from public, anon;
grant execute on function public.is_workspace_editor(uuid) to authenticated, service_role;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  display text;
begin
  display := coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1), 'Studio');

  insert into public.profiles (id, display_name)
  values (new.id, display);

  insert into public.workspaces (name, owner_id)
  values (display || ' Studio', new.id)
  returning id into new_workspace_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (new_workspace_id, new.id, 'owner');

  insert into public.credit_ledger (workspace_id, entry_type, amount, balance_after, idempotency_key, metadata)
  values (new_workspace_id, 'grant', 120, 120, 'signup-grant-' || new.id::text, jsonb_build_object('reason', 'signup'));

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated, service_role;

-- Credit mutations are service_role only. Balance is SUM(amount) under a
-- workspace row lock so concurrent reserves cannot overspend.
create or replace function public.reserve_workspace_credits(
  p_workspace_id uuid,
  p_generation_id uuid,
  p_amount numeric,
  p_idempotency_key text
) returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance numeric;
  v_existing public.credit_ledger%rowtype;
  v_generation_workspace uuid;
begin
  if p_workspace_id is null or p_generation_id is null then
    raise exception 'workspace_id and generation_id are required';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'reserve amount must be positive';
  end if;
  if p_idempotency_key is null or length(btrim(p_idempotency_key)) = 0 then
    raise exception 'idempotency_key is required';
  end if;

  perform 1
  from public.workspaces w
  where w.id = p_workspace_id
  for update;
  if not found then
    raise exception 'workspace not found';
  end if;

  select g.workspace_id
    into v_generation_workspace
  from public.generations g
  where g.id = p_generation_id;
  if v_generation_workspace is distinct from p_workspace_id then
    raise exception 'generation does not belong to workspace';
  end if;

  select *
    into v_existing
  from public.credit_ledger l
  where l.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.workspace_id is distinct from p_workspace_id then
      raise exception 'idempotency_key already used';
    end if;
    select coalesce(sum(l.amount), 0)
      into v_balance
    from public.credit_ledger l
    where l.workspace_id = p_workspace_id;
    return v_balance;
  end if;

  select coalesce(sum(l.amount), 0)
    into v_balance
  from public.credit_ledger l
  where l.workspace_id = p_workspace_id;

  if v_balance < p_amount then
    raise exception 'insufficient credits';
  end if;

  v_balance := v_balance - p_amount;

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
    'reserve',
    -p_amount,
    v_balance,
    p_idempotency_key,
    jsonb_build_object('reserved', p_amount)
  );

  return v_balance;
end;
$$;

revoke all on function public.reserve_workspace_credits(uuid, uuid, numeric, text)
  from public, anon, authenticated;
grant execute on function public.reserve_workspace_credits(uuid, uuid, numeric, text)
  to service_role;

create or replace function public.append_workspace_credit(
  p_workspace_id uuid,
  p_generation_id uuid,
  p_entry_type text,
  p_amount numeric,
  p_idempotency_key text
) returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance numeric;
  v_existing public.credit_ledger%rowtype;
  v_generation_workspace uuid;
begin
  if p_workspace_id is null then
    raise exception 'workspace_id is required';
  end if;
  if p_entry_type is null or p_entry_type not in (
    'grant', 'capture', 'refund', 'purchase', 'adjustment'
  ) then
    raise exception 'entry_type must be grant, capture, refund, purchase, or adjustment';
  end if;
  if p_amount is null then
    raise exception 'amount is required';
  end if;
  if p_idempotency_key is null or length(btrim(p_idempotency_key)) = 0 then
    raise exception 'idempotency_key is required';
  end if;

  perform 1
  from public.workspaces w
  where w.id = p_workspace_id
  for update;
  if not found then
    raise exception 'workspace not found';
  end if;

  if p_generation_id is not null then
    select g.workspace_id
      into v_generation_workspace
    from public.generations g
    where g.id = p_generation_id;
    if v_generation_workspace is distinct from p_workspace_id then
      raise exception 'generation does not belong to workspace';
    end if;
  end if;

  select *
    into v_existing
  from public.credit_ledger l
  where l.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.workspace_id is distinct from p_workspace_id then
      raise exception 'idempotency_key already used';
    end if;
    select coalesce(sum(l.amount), 0)
      into v_balance
    from public.credit_ledger l
    where l.workspace_id = p_workspace_id;
    return v_balance;
  end if;

  select coalesce(sum(l.amount), 0)
    into v_balance
  from public.credit_ledger l
  where l.workspace_id = p_workspace_id;

  if v_balance + p_amount < 0 then
    raise exception 'insufficient credits';
  end if;

  v_balance := v_balance + p_amount;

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
    p_entry_type,
    p_amount,
    v_balance,
    p_idempotency_key,
    '{}'::jsonb
  );

  return v_balance;
end;
$$;

revoke all on function public.append_workspace_credit(uuid, uuid, text, numeric, text)
  from public, anon, authenticated;
grant execute on function public.append_workspace_credit(uuid, uuid, text, numeric, text)
  to service_role;

create or replace function public.jobs_generation_same_workspace()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.generation_id is null then
    return new;
  end if;
  if new.workspace_id is null then
    raise exception 'jobs.generation_id requires jobs.workspace_id';
  end if;
  if not exists (
    select 1
    from public.generations g
    where g.id = new.generation_id
      and g.workspace_id = new.workspace_id
  ) then
    raise exception 'jobs.generation_id must belong to the same workspace_id';
  end if;
  return new;
end;
$$;

revoke all on function public.jobs_generation_same_workspace()
  from public, anon, authenticated, service_role;

drop trigger if exists jobs_generation_same_workspace on public.jobs;
create trigger jobs_generation_same_workspace
  before insert or update of generation_id, workspace_id
  on public.jobs
  for each row
  execute function public.jobs_generation_same_workspace();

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

-- Present live, with EXECUTE revoked from API roles. No event trigger currently
-- calls this function. Recreating the function does not attach a trigger.
create or replace function public.rls_auto_enable()
returns event_trigger
language plpgsql
security definer
set search_path = 'pg_catalog'
as $$
declare
  cmd record;
  tbl name;
begin
  for cmd in
    select *
    from pg_event_trigger_ddl_commands()
    where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      and object_type in ('table','partitioned table')
  loop
     if cmd.schema_name is not null and cmd.schema_name in ('public') and cmd.schema_name not in ('pg_catalog','information_schema') and cmd.schema_name not like 'pg_toast%' and cmd.schema_name not like 'pg_temp%' then
      begin
        select c.relname into tbl from pg_catalog.pg_class c where c.oid = cmd.objid;
        execute format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        raise log 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      exception
        when others then
          raise log 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      end;
     else
        raise log 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     end if;
  end loop;
end;
$$;

revoke all on function public.rls_auto_enable() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Auth trigger
-- ---------------------------------------------------------------------------

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.projects enable row level security;
alter table public.generations enable row level security;
alter table public.assets enable row level security;
alter table public.characters enable row level security;
alter table public.provider_jobs enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.timelines enable row level security;
alter table public.outbox_events enable row level security;
alter table public.notifications enable row level security;
alter table public.jobs enable row level security;
alter table public.webhook_events enable row level security;
alter table public.series enable row level security;
alter table public.series_characters enable row level security;
alter table public.episodes enable row level security;
alter table public.episode_scenes enable row level security;
alter table public.series_memory enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists workspaces_select_member on public.workspaces;
create policy workspaces_select_member on public.workspaces
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    or exists (
      select 1
      from public.workspace_members m
      where m.workspace_id = workspaces.id
        and m.user_id = (select auth.uid())
    )
  );

drop policy if exists workspaces_update_owner on public.workspaces;
create policy workspaces_update_owner on public.workspaces
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists workspace_members_select_own on public.workspace_members;
create policy workspace_members_select_own on public.workspace_members
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists projects_select_member on public.projects;
create policy projects_select_member on public.projects
  for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists projects_insert_member on public.projects;
create policy projects_insert_member on public.projects
  for insert to authenticated
  with check (is_workspace_editor(workspace_id) and created_by = (select auth.uid()));

drop policy if exists projects_update_member on public.projects;
create policy projects_update_member on public.projects
  for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

drop policy if exists projects_delete_member on public.projects;
create policy projects_delete_member on public.projects
  for delete to authenticated
  using (is_workspace_editor(workspace_id));

drop policy if exists generations_select_member on public.generations;
create policy generations_select_member on public.generations
  for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists generations_insert_member on public.generations;
drop policy if exists generations_update_member on public.generations;

drop policy if exists assets_select_member on public.assets;
create policy assets_select_member on public.assets
  for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists assets_insert_member on public.assets;
drop policy if exists assets_update_member on public.assets;
drop policy if exists assets_delete_member on public.assets;

drop policy if exists characters_select_member on public.characters;
create policy characters_select_member on public.characters
  for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists characters_insert_member on public.characters;
create policy characters_insert_member on public.characters
  for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists characters_update_member on public.characters;
create policy characters_update_member on public.characters
  for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

drop policy if exists characters_delete_member on public.characters;
create policy characters_delete_member on public.characters
  for delete to authenticated
  using (is_workspace_editor(workspace_id));

drop policy if exists provider_jobs_select_member on public.provider_jobs;
create policy provider_jobs_select_member on public.provider_jobs
  for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists provider_jobs_insert_member on public.provider_jobs;
drop policy if exists provider_jobs_update_member on public.provider_jobs;

drop policy if exists credit_ledger_select_member on public.credit_ledger;
create policy credit_ledger_select_member on public.credit_ledger
  for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists credit_ledger_insert_member on public.credit_ledger;

drop policy if exists timelines_select_member on public.timelines;
create policy timelines_select_member on public.timelines
  for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists timelines_insert_member on public.timelines;
create policy timelines_insert_member on public.timelines
  for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists timelines_update_member on public.timelines;
create policy timelines_update_member on public.timelines
  for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

drop policy if exists outbox_select_member on public.outbox_events;
create policy outbox_select_member on public.outbox_events
  for select to authenticated
  using (workspace_id is not null and is_workspace_member(workspace_id));

drop policy if exists outbox_insert_member on public.outbox_events;
create policy outbox_insert_member on public.outbox_events
  for insert to authenticated
  with check (workspace_id is not null and is_workspace_member(workspace_id));

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists notifications_insert_own on public.notifications;
create policy notifications_insert_own on public.notifications
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists jobs_select_member on public.jobs;
create policy jobs_select_member on public.jobs
  for select to authenticated
  using (workspace_id is not null and is_workspace_member(workspace_id));

drop policy if exists jobs_insert_member on public.jobs;
drop policy if exists jobs_update_member on public.jobs;

-- webhook_events has RLS enabled and no policies. Access is service_role only.

drop policy if exists series_select_member on public.series;
create policy series_select_member on public.series
  for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists series_insert_member on public.series;
create policy series_insert_member on public.series
  for insert to authenticated
  with check (is_workspace_editor(workspace_id) and created_by = (select auth.uid()));

drop policy if exists series_update_member on public.series;
create policy series_update_member on public.series
  for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

drop policy if exists series_delete_member on public.series;
create policy series_delete_member on public.series
  for delete to authenticated
  using (is_workspace_editor(workspace_id));

drop policy if exists series_characters_select_member on public.series_characters;
create policy series_characters_select_member on public.series_characters
  for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists series_characters_insert_member on public.series_characters;
create policy series_characters_insert_member on public.series_characters
  for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists series_characters_update_member on public.series_characters;
create policy series_characters_update_member on public.series_characters
  for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

drop policy if exists series_characters_delete_member on public.series_characters;
create policy series_characters_delete_member on public.series_characters
  for delete to authenticated
  using (is_workspace_editor(workspace_id));

drop policy if exists episodes_select_member on public.episodes;
create policy episodes_select_member on public.episodes
  for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists episodes_insert_member on public.episodes;
create policy episodes_insert_member on public.episodes
  for insert to authenticated
  with check (is_workspace_editor(workspace_id) and created_by = (select auth.uid()));

drop policy if exists episodes_update_member on public.episodes;
create policy episodes_update_member on public.episodes
  for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

drop policy if exists episodes_delete_member on public.episodes;
create policy episodes_delete_member on public.episodes
  for delete to authenticated
  using (is_workspace_editor(workspace_id));

drop policy if exists episode_scenes_select_member on public.episode_scenes;
create policy episode_scenes_select_member on public.episode_scenes
  for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists episode_scenes_insert_member on public.episode_scenes;
create policy episode_scenes_insert_member on public.episode_scenes
  for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists episode_scenes_update_member on public.episode_scenes;
create policy episode_scenes_update_member on public.episode_scenes
  for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

drop policy if exists episode_scenes_delete_member on public.episode_scenes;
create policy episode_scenes_delete_member on public.episode_scenes
  for delete to authenticated
  using (is_workspace_editor(workspace_id));

drop policy if exists series_memory_select_member on public.series_memory;
create policy series_memory_select_member on public.series_memory
  for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists series_memory_insert_member on public.series_memory;
create policy series_memory_insert_member on public.series_memory
  for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists series_memory_update_member on public.series_memory;
create policy series_memory_update_member on public.series_memory
  for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

-- ---------------------------------------------------------------------------
-- Grants for a fresh install. anon has no table grants. webhook_events is
-- service_role only.
-- authenticated needs DELETE on characters: delete_character uses the user JWT
-- and characters_delete_member already allows member deletes. Live production
-- still lacks that GRANT; this snapshot does not ALTER production.
-- series / episodes / episode_scenes / series_characters / series_memory have
-- no live service_role table grants.
-- assets, generations, jobs, provider_jobs, and credit_ledger are SELECT-only
-- for authenticated. Writes go through service_role (and credit RPCs).
-- ---------------------------------------------------------------------------

revoke all on public.assets from authenticated;
grant select on public.assets to authenticated;
grant select, insert, update, delete on public.assets to service_role;

grant select, insert, update, delete on public.characters to authenticated;
grant select, insert, update, delete on public.characters to service_role;

revoke all on public.credit_ledger from authenticated;
grant select on public.credit_ledger to authenticated;
grant select, insert, update, delete on public.credit_ledger to service_role;

grant select, insert, update, delete on public.episode_scenes to authenticated;
grant select, insert, update, delete on public.episodes to authenticated;

revoke all on public.generations from authenticated;
grant select on public.generations to authenticated;
grant select, insert, update, delete on public.generations to service_role;

revoke all on public.jobs from authenticated;
grant select on public.jobs to authenticated;
grant select, insert, update, delete on public.jobs to service_role;

grant select, insert, update on public.notifications to authenticated;
grant select, insert, update, delete on public.notifications to service_role;

grant select, insert on public.outbox_events to authenticated;
grant select, insert, update, delete on public.outbox_events to service_role;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;

grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, update, delete on public.projects to service_role;

revoke all on public.provider_jobs from authenticated;
grant select on public.provider_jobs to authenticated;
grant select, insert, update, delete on public.provider_jobs to service_role;

grant select, insert, update, delete on public.series to authenticated;
grant select, insert, update, delete on public.series_characters to authenticated;
grant select, insert, update on public.series_memory to authenticated;

grant select, insert, update on public.timelines to authenticated;
grant select, insert, update, delete on public.timelines to service_role;

grant select, insert, update, delete on public.webhook_events to service_role;

grant select on public.workspace_members to authenticated;
grant select, insert, update, delete on public.workspace_members to service_role;

grant select, update on public.workspaces to authenticated;
grant select, insert, update, delete on public.workspaces to service_role;

-- ---------------------------------------------------------------------------
-- Core storage buckets and object policies.
-- The editor bucket and editor_storage_owner policy are in editor_schema.sql.
-- editor_storage_owner qualifies storage.objects.name because workspaces also
-- has a name column. Do not revert that qualification.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit)
values
  ('zyliad-media', 'zyliad-media', false, 524288000),
  ('zyliad-exports', 'zyliad-exports', false, 524288000)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit;

drop policy if exists storage_zyliad_select on storage.objects;
create policy storage_zyliad_select on storage.objects
  for select to authenticated
  using (
    bucket_id = any (array['zyliad-media'::text, 'zyliad-exports'::text])
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists storage_zyliad_insert on storage.objects;
create policy storage_zyliad_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = any (array['zyliad-media'::text, 'zyliad-exports'::text])
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists storage_zyliad_update on storage.objects;
create policy storage_zyliad_update on storage.objects
  for update to authenticated
  using (
    bucket_id = any (array['zyliad-media'::text, 'zyliad-exports'::text])
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  )
  with check (
    bucket_id = any (array['zyliad-media'::text, 'zyliad-exports'::text])
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists storage_zyliad_delete on storage.objects;
create policy storage_zyliad_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = any (array['zyliad-media'::text, 'zyliad-exports'::text])
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );
