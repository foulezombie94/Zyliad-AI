# Database migrations

Zyliad versions schema as SQL files in `backend/supabase/`. There is no automatic migration runner in the app, the API, or CI today. Nothing in this repo applies SQL on startup.

Production already has the live objects. These files are a reconstruction of that schema so it can be reviewed and recreated. They were written from read-only catalog queries. Applying them is a manual step.

## Files and apply order

1. `backend/supabase/core_schema.sql` — core public tables, functions, RLS, grants, `zyliad-media` and `zyliad-exports`.
2. `backend/supabase/editor_schema.sql` — editor tables, claim RPCs, `editor` bucket and storage policy.

Apply core first. Editor tables reference `public.workspaces` and editor policies call `is_workspace_member`.

Keep `editor_schema.sql` as it is. The live editor storage policy uses `storage.foldername(storage.objects.name)` because `workspaces` also has a `name` column.

## How to apply

Use the Supabase SQL editor on the target project:

1. Open the project SQL editor.
2. Paste `core_schema.sql` and run it.
3. Paste `editor_schema.sql` and run it.

Both files are written to be re-runnable: `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION`, and `DROP POLICY IF EXISTS` followed by `CREATE POLICY`.

`CREATE TABLE IF NOT EXISTS` does not add columns to a table that already exists. These files recreate a missing schema; they do not drift-repair an older table definition.

Do not put service-role keys, database passwords, or JWT secrets in these SQL files.

## What this repo does not do

- No `supabase db push`, no migration folder runner, and no process that applies SQL when the API boots.
- No automatic apply to production from this documentation task.
- Hosted migration history on the live project is a record of earlier dashboard/MCP applies. It is not wired to these repo files.

## Live migration history (read-only snapshot)

The hosted project has recorded these versions. They are listed for traceability. The repo files above are the current source snapshot, not a replay of each historical step.

| Version | Name |
| --- | --- |
| `20261223150309` | `zyliad_v1_schema` |
| `20261223150355` | `revoke_rls_auto_enable_execute` |
| `20261223150453` | `zyliad_member_write_policies` |
| `20261223150935` | `fix_workspace_rls_recursion` |
| `20261223173917` | `create_series_episode_memory` |
| `20261223175529` | `extend_series_theme_check` |
| `20261223180028` | `add_series_generation_settings` |
| `20261223180401` | `characters_delete_member_policy` |
| `20261224184703` | `editor_durable_jobs_storage` |
| `20261224190735` | `fix_editor_storage_foldername_policy` |
| `20261224190815` | `qualify_editor_storage_object_name` |

## Fresh project checklist

1. Create a Supabase project with Auth enabled.
2. Run `core_schema.sql`, then `editor_schema.sql`, in the SQL editor.
3. Confirm Data API grants: new public tables need explicit `GRANT` before PostgREST can see them.
4. Point the app at the project URL and keys through environment variables, not SQL files.

## Changing schema later

Until a runner exists:

1. Edit the snapshot SQL (or add a new `.sql` file next to these).
2. Apply the change by hand in the SQL editor.
3. Update [DATABASE.md](./DATABASE.md) so the dictionary matches live.

Prefer additive, re-runnable SQL. Avoid `DROP TABLE` on production.
