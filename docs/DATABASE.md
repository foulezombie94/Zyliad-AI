# Zyliad database

Data dictionary for the live Supabase project (`ZILAD`, Postgres 17). Schema files live in `backend/supabase/`. Apply order and runner notes are in [MIGRATIONS.md](./MIGRATIONS.md).

Tenancy is workspace-based. A signed-in user gets a `profiles` row, a personal workspace, an `owner` membership, and a signup credit grant from `handle_new_user`. Most product rows carry `workspace_id` and are visible to workspace members through `is_workspace_member`.

`anon` has no table grants. `authenticated` access is grant + RLS. `service_role` bypasses RLS and is used by the API worker.

## Schema files

| File | Contents |
| --- | --- |
| `backend/supabase/core_schema.sql` | Core public tables, keys, indexes, functions, auth trigger, RLS, grants, `zyliad-media` / `zyliad-exports` storage |
| `backend/supabase/editor_schema.sql` | `editor_uploads`, `editor_docs`, `editor_export_jobs`, claim RPCs, `editor` bucket |

The live editor storage policy uses `storage.foldername(storage.objects.name)` because `workspaces` also has a `name` column. Keep that qualification.

## Extensions in use

Installed: `pgcrypto`, `uuid-ossp`, `pg_stat_statements`, `pg_cron`, `supabase_vault`, `plpgsql`. No `pg_cron` jobs are scheduled. No public sequences, enums, or views.

## Functions

| Function | Kind | Notes |
| --- | --- | --- |
| `is_workspace_member(p_workspace_id uuid)` | `STABLE SECURITY DEFINER`, `search_path = ''` | True when `auth.uid()` is in `workspace_members`. Executable by `authenticated` and `service_role`. |
| `handle_new_user()` | `SECURITY DEFINER` trigger, `search_path = ''` | After insert on `auth.users`: profile, workspace, owner membership, 120-credit signup grant. Execute revoked from API roles. |
| `rls_auto_enable()` | event trigger function | Present live. Execute revoked from API roles. No event trigger currently calls it. |
| `claim_editor_export_job(worker text)` | editor RPC | `service_role` only. Defined in `editor_schema.sql`. |
| `claim_own_editor_export_job(job uuid)` | editor RPC | `authenticated` and `service_role`. Defined in `editor_schema.sql`. |

Trigger: `on_auth_user_created` AFTER INSERT ON `auth.users` FOR EACH ROW EXECUTE `handle_new_user()`.

## Storage buckets

| Bucket | Public | Size limit | Policy |
| --- | --- | --- | --- |
| `zyliad-media` | no | 500 MiB | First path folder must equal `auth.uid()` |
| `zyliad-exports` | no | 500 MiB | First path folder must equal `auth.uid()` |
| `editor` | no | 80 MiB | Workspace member of the first path folder (`editor_schema.sql`) |

Live also has `chat-attachments` and `chat-avatars`. Those buckets are not part of the Zyliad schema files.

## Core tables

All core tables have RLS enabled and not forced. Replica identity is default (primary key). No table comments are stored in Postgres.

### `profiles`

App user profile. `id` is the Auth user id.

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | no | | PK, FK `auth.users(id)` ON DELETE CASCADE |
| `display_name` | text | yes | | |
| `avatar_url` | text | yes | | |
| `created_at` | timestamptz | no | `now()` | |
| `updated_at` | timestamptz | no | `now()` | |

RLS: select/update own row. Grants: `authenticated` SELECT, UPDATE; `service_role` ALL.

### `workspaces`

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `name` | text | no | | |
| `owner_id` | uuid | no | | FK `profiles(id)` ON DELETE CASCADE |
| `created_at` | timestamptz | no | `now()` | |
| `updated_at` | timestamptz | no | `now()` | |

Index: `workspaces_owner_id_idx`. RLS: select if owner or member; update if owner. Grants: `authenticated` SELECT, UPDATE; `service_role` ALL. Inserts happen in `handle_new_user`.

### `workspace_members`

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `workspace_id` | uuid | no | | PK, FK `workspaces(id)` ON DELETE CASCADE |
| `user_id` | uuid | no | | PK, FK `profiles(id)` ON DELETE CASCADE |
| `role` | text | no | | `owner` \| `editor` \| `viewer` |
| `created_at` | timestamptz | no | `now()` | |

Index: `workspace_members_user_id_idx`. RLS: select own membership rows. Grants: `authenticated` SELECT; `service_role` ALL.

### `projects`

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `workspace_id` | uuid | no | | FK `workspaces` CASCADE |
| `created_by` | uuid | no | | FK `profiles` RESTRICT |
| `title` | text | no | | |
| `prompt` | text | no | `''` | |
| `format` | text | no | `vertical` | `vertical` \| `horizontal` \| `square` |
| `duration_seconds` | integer | no | `30` | 8–180 |
| `status` | text | no | `draft` | `draft` \| `generating` \| `ready` \| `failed` |
| `cover_asset_id` | uuid | yes | | FK `assets` SET NULL |
| `created_at` | timestamptz | no | `now()` | |
| `updated_at` | timestamptz | no | `now()` | |

Indexes: workspace, created_by, cover asset, `(workspace_id, updated_at DESC)`. RLS: member select/update; insert if member and `created_by = auth.uid()`. Grants: `authenticated` SELECT, INSERT, UPDATE; `service_role` ALL.

### `generations`

One generation run for a project.

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `project_id` | uuid | no | | FK `projects` CASCADE |
| `workspace_id` | uuid | no | | FK `workspaces` CASCADE |
| `created_by` | uuid | no | | FK `profiles` RESTRICT |
| `status` | text | no | `queued` | pipeline statuses through `completed` / `failed` / `cancelled` |
| `current_step` | text | yes | | |
| `progress_completed` | integer | no | `0` | |
| `progress_total` | integer | no | `0` | |
| `error_message` | text | yes | | |
| `prompt` | text | no | | |
| `story` | jsonb | yes | | |
| `storyboard` | jsonb | yes | | |
| `production_plan` | jsonb | yes | | |
| `estimated_credits` | numeric | yes | | |
| `reserved_credits` | numeric | yes | | |
| `actual_credits` | numeric | yes | | |
| `output_asset_id` | uuid | yes | | FK `assets` SET NULL |
| `created_at` | timestamptz | no | `now()` | |
| `updated_at` | timestamptz | no | `now()` | |
| `completed_at` | timestamptz | yes | | |

Status values: `queued`, `planning`, `writing`, `story_review`, `storyboarding`, `generating_assets`, `generating_video`, `quality_check`, `audio_processing`, `assembling`, `exporting`, `completed`, `failed`, `cancelled`.

Indexes: project, workspace, created_by, output asset, `(status, updated_at)`. RLS and grants match `projects`.

### `assets`

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `workspace_id` | uuid | no | | FK `workspaces` CASCADE |
| `project_id` | uuid | yes | | FK `projects` CASCADE |
| `generation_id` | uuid | yes | | FK `generations` SET NULL |
| `shot_id` | text | yes | | |
| `kind` | text | no | | image, video, audio, music, sfx, export, reference, subtitle |
| `role` | text | no | `source` | source \| temporary \| export |
| `storage_provider` | text | no | `local` | local \| r2 \| supabase |
| `storage_key` | text | no | | |
| `mime_type` | text | yes | | |
| `byte_size` | bigint | yes | | |
| `duration_ms` | integer | yes | | |
| `width` | integer | yes | | |
| `height` | integer | yes | | |
| `metadata` | jsonb | no | `{}` | |
| `created_at` | timestamptz | no | `now()` | |

Indexes: workspace, project, generation, `(generation_id, shot_id)`. RLS: member select/insert. Grants: `authenticated` SELECT, INSERT; `service_role` ALL.

### `characters`

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `workspace_id` | uuid | no | | FK `workspaces` CASCADE |
| `project_id` | uuid | yes | | FK `projects` CASCADE |
| `generation_id` | uuid | yes | | FK `generations` SET NULL |
| `name` | text | no | | |
| `identity` | jsonb | no | `{}` | |
| `appearance` | jsonb | no | `{}` | |
| `voice` | jsonb | no | `{}` | |
| `reference_asset_id` | uuid | yes | | FK `assets` SET NULL |
| `created_at` | timestamptz | no | `now()` | |
| `updated_at` | timestamptz | no | `now()` | |

RLS: member select/insert/update/delete. Snapshot grants: `authenticated` SELECT, INSERT, UPDATE, DELETE; `service_role` ALL. The API `delete_character` handler deletes as the user JWT, so a fresh install must grant DELETE. Live production still grants `authenticated` only SELECT, INSERT, UPDATE, so the delete policy cannot succeed for that role until a grant is applied on the hosted project.

### `provider_jobs`

External provider work for a generation.

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `generation_id` | uuid | no | | FK `generations` CASCADE |
| `workspace_id` | uuid | no | | FK `workspaces` CASCADE |
| `shot_id` | text | yes | | |
| `provider` | text | no | | |
| `category` | text | no | | llm, image, video, audio, lipsync, music, sfx |
| `external_job_id` | text | yes | | unique with provider when not null |
| `status` | text | no | `queued` | queued, submitted, processing, succeeded, failed, cancelled, unknown |
| `request_payload` | jsonb | no | `{}` | |
| `response_payload` | jsonb | yes | | |
| `webhook_event_id` | text | yes | | unique with provider when not null |
| `cost_usd` | numeric | yes | | |
| `attempt` | integer | no | `1` | |
| `submitted_at` | timestamptz | yes | | |
| `completed_at` | timestamptz | yes | | |
| `last_checked_at` | timestamptz | yes | | |
| `error_message` | text | yes | | |
| `created_at` | timestamptz | no | `now()` | |
| `updated_at` | timestamptz | no | `now()` | |

RLS: member select/insert/update. Grants: `authenticated` SELECT, INSERT, UPDATE; `service_role` ALL.

### `credit_ledger`

Append-only credit movements per workspace.

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `workspace_id` | uuid | no | | FK `workspaces` CASCADE |
| `generation_id` | uuid | yes | | FK `generations` SET NULL |
| `entry_type` | text | no | | grant, reserve, capture, refund, purchase, adjustment |
| `amount` | numeric | no | | |
| `balance_after` | numeric | no | | |
| `idempotency_key` | text | no | | unique |
| `metadata` | jsonb | no | `{}` | |
| `created_at` | timestamptz | no | `now()` | |

Index: `(workspace_id, created_at DESC)`. RLS: member select/insert. Grants: `authenticated` SELECT, INSERT; `service_role` ALL.

### `timelines`

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `project_id` | uuid | no | | FK `projects` CASCADE |
| `generation_id` | uuid | no | | FK `generations` CASCADE |
| `workspace_id` | uuid | no | | FK `workspaces` CASCADE |
| `version` | integer | no | `1` | unique with `generation_id` |
| `config` | jsonb | no | `{}` | |
| `created_at` | timestamptz | no | `now()` | |
| `updated_at` | timestamptz | no | `now()` | |

RLS: member select/insert/update. Grants: `authenticated` SELECT, INSERT, UPDATE; `service_role` ALL.

### `outbox_events`

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `workspace_id` | uuid | yes | | FK `workspaces` CASCADE |
| `generation_id` | uuid | yes | | FK `generations` CASCADE |
| `event_type` | text | no | | |
| `payload` | jsonb | no | `{}` | |
| `published_at` | timestamptz | yes | | unpublished when null |
| `created_at` | timestamptz | no | `now()` | |

Partial index on unpublished rows. RLS: member select/insert when `workspace_id` is set. Grants: `authenticated` SELECT, INSERT; `service_role` ALL.

### `notifications`

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no | | FK `profiles` CASCADE |
| `workspace_id` | uuid | yes | | FK `workspaces` CASCADE |
| `kind` | text | no | | |
| `title` | text | no | | |
| `body` | text | yes | | |
| `data` | jsonb | no | `{}` | |
| `read_at` | timestamptz | yes | | |
| `created_at` | timestamptz | no | `now()` | |

Index: `(user_id, created_at DESC)`. RLS: select/insert/update own rows. Grants: `authenticated` SELECT, INSERT, UPDATE; `service_role` ALL.

### `jobs`

Internal worker queue.

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `generation_id` | uuid | yes | | FK `generations` CASCADE |
| `workspace_id` | uuid | yes | | FK `workspaces` CASCADE |
| `kind` | text | no | | |
| `status` | text | no | `queued` | queued, running, succeeded, failed, cancelled |
| `payload` | jsonb | no | `{}` | |
| `attempts` | integer | no | `0` | |
| `max_attempts` | integer | no | `2` | |
| `run_at` | timestamptz | no | `now()` | |
| `locked_at` | timestamptz | yes | | |
| `locked_by` | text | yes | | |
| `last_error` | text | yes | | |
| `idempotency_key` | text | yes | | unique |
| `created_at` | timestamptz | no | `now()` | |
| `updated_at` | timestamptz | no | `now()` | |

Partial claim index on queued `(status, run_at)`. RLS: member select/insert/update when `workspace_id` is set. Grants: `authenticated` SELECT, INSERT, UPDATE; `service_role` ALL.

### `webhook_events`

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `provider` | text | no | | unique with `event_id` |
| `event_id` | text | no | | |
| `payload` | jsonb | no | | |
| `processed_at` | timestamptz | yes | | |
| `created_at` | timestamptz | no | `now()` | |

RLS enabled, no policies. Grants: `service_role` ALL only.

### `series`

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `workspace_id` | uuid | no | | FK `workspaces` CASCADE |
| `created_by` | uuid | no | | FK `profiles` (no ON DELETE action) |
| `title` | text | no | | |
| `logline` | text | no | `''` | |
| `theme` | text | no | `realistic` | fruit, anime, horror, clay, animals, realistic, objects, micro-drama, pov, vlog, explainer, custom |
| `custom_style` | text | yes | | |
| `format` | text | no | `vertical` | vertical \| horizontal \| square |
| `status` | text | no | `draft` | draft \| in_progress \| completed |
| `created_at` | timestamptz | no | `now()` | |
| `updated_at` | timestamptz | no | `now()` | |
| `image_model` | text | no | `nano-banana` | |
| `video_model` | text | no | `veo-31-fast` | |
| `subtitles` | boolean | no | `true` | |
| `music` | boolean | no | `true` | |

RLS: member select/update/delete; insert if member and `created_by = auth.uid()`. Grants: `authenticated` SELECT, INSERT, UPDATE, DELETE. No live `service_role` table grant.

### `series_characters`

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `series_id` | uuid | no | | PK, FK `series` CASCADE |
| `character_id` | uuid | no | | PK, FK `characters` CASCADE |
| `workspace_id` | uuid | no | | FK `workspaces` CASCADE |
| `role` | text | no | `''` | |
| `created_at` | timestamptz | no | `now()` | |

RLS: member select/insert/update/delete. Grants: `authenticated` ALL of those. No live `service_role` table grant.

### `episodes`

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `series_id` | uuid | no | | FK `series` CASCADE |
| `workspace_id` | uuid | no | | FK `workspaces` CASCADE |
| `created_by` | uuid | no | | FK `profiles` |
| `number` | integer | no | | `>= 1`, unique per series |
| `title` | text | no | | |
| `prompt` | text | no | `''` | |
| `script` | text | no | `''` | |
| `summary` | text | no | `''` | |
| `status` | text | no | `draft` | draft, ready, generating, completed, failed |
| `project_id` | uuid | yes | | FK `projects` SET NULL |
| `generation_id` | uuid | yes | | FK `generations` SET NULL |
| `story` | jsonb | yes | | |
| `storyboard` | jsonb | yes | | |
| `created_at` | timestamptz | no | `now()` | |
| `updated_at` | timestamptz | no | `now()` | |

RLS: member select/update/delete; insert if member and `created_by = auth.uid()`. Grants: `authenticated` SELECT, INSERT, UPDATE, DELETE. No live `service_role` table grant.

### `episode_scenes`

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `episode_id` | uuid | no | | FK `episodes` CASCADE |
| `workspace_id` | uuid | no | | FK `workspaces` CASCADE |
| `scene_number` | integer | no | | `>= 1`, unique per episode |
| `title` | text | no | `''` | |
| `setting` | text | no | `''` | |
| `action` | text | no | `''` | |
| `dialogue` | text | no | `''` | |

RLS: member select/insert/update/delete. Grants: `authenticated` those four. No live `service_role` table grant.

### `series_memory`

Continuity store, one row per series.

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `series_id` | uuid | no | | PK, FK `series` CASCADE |
| `workspace_id` | uuid | no | | FK `workspaces` CASCADE |
| `summary` | text | no | `''` | |
| `events` | jsonb | no | `[]` | |
| `relationships` | jsonb | no | `[]` | |
| `locations` | jsonb | no | `[]` | |
| `unresolved` | jsonb | no | `[]` | |
| `character_arcs` | jsonb | no | `[]` | |
| `updated_at` | timestamptz | no | `now()` | |

RLS: member select/insert/update. Grants: `authenticated` SELECT, INSERT, UPDATE. No live `service_role` table grant.

## Editor tables

Defined in `editor_schema.sql`. All have RLS enabled.

### `editor_uploads`

User media staged for the editor. PK `id` (no default; the API supplies it). FK `workspace_id` → `workspaces` CASCADE. `kind` is video \| image \| audio. `size_bytes > 0`. RLS: member ALL, insert also requires `user_id = auth.uid()`.

### `editor_docs`

PK `(workspace_id, key)`. JSON document per workspace key. RLS: member ALL.

### `editor_export_jobs`

Durable export queue. PK `id` (API-supplied). Status: queued, running, cancel_requested, cancelled, failed, completed. Unique partial index: one active job per user. RLS: owner select/insert/update, plus workspace membership. Claim RPCs lock queued rows.

## Relationship sketch

```
auth.users 1—1 profiles
profiles 1—* workspaces (owner)
workspaces 1—* workspace_members *—1 profiles
workspaces 1—* projects 1—* generations
projects / generations 1—* assets, characters
generations 1—* provider_jobs, timelines, jobs, credit_ledger, outbox_events
workspaces 1—* series 1—* episodes 1—* episode_scenes
series 1—1 series_memory
series *—* characters via series_characters
workspaces 1—* editor_uploads, editor_docs, editor_export_jobs
```

## Grant notes

Snapshot grants are what a fresh install applies. Live production is recorded separately so a later hosted grant change stays intentional. This documentation task does not ALTER production.

- Snapshot `characters`: `authenticated` SELECT, INSERT, UPDATE, DELETE, matching `delete_character` (user JWT) and `characters_delete_member`.
- Live `characters`: delete policy exists; `authenticated` still lacks DELETE (SELECT, INSERT, UPDATE only). `service_role` has ALL.
- Series tables: `authenticated` grants only; no `service_role` table grants.
- `webhook_events`: `service_role` only, RLS with no policies.
- New public tables are not automatically exposed to the Data API; grants must be explicit.
