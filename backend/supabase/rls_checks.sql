-- Two-user RLS isolation checks for a THROWAWAY local database only.
--
-- DO NOT run this file against production or any shared Supabase project.
-- DO NOT paste production JWTs, service-role keys, or real user ids.
--
-- Prerequisites (local / disposable Postgres with a Supabase-like auth schema):
--   1. Apply core_schema.sql, then editor_schema.sql.
--   2. Create two auth users (user_a, user_b) through the local Auth API or
--      by inserting into auth.users in the throwaway instance.
--   3. Sign in as each user and set request.jwt.claim.sub to that user's uuid
--      if you are using raw SQL with a simulated auth.uid().
--
-- These statements are written as a checklist. A vanilla Postgres without
-- auth.uid() / storage.foldername cannot execute the live policy checks.
-- CI runs scripts/validate-sql.mjs instead (static assertions, no network).
--
-- Expected isolation:
--   * User A cannot SELECT User B's profiles, notifications, editor_export_jobs,
--     editor_uploads, or workspace-scoped rows (projects, generations, jobs).
--   * jobs has no user_id column: isolation is workspace membership.
--     is_workspace_member(workspace_id) requires workspace_members.user_id = auth.uid().
--   * editor_export_jobs policies require user_id = auth.uid().
--   * editor storage policy uses storage.foldername(storage.objects.name).
--
-- Example session setup on a local Supabase:
--   select set_config('request.jwt.claim.sub', '<USER_A_UUID>', true);
--   set role authenticated;
--
-- Then, as user A, every query below should return 0 rows for user B data.

-- 1. Profiles: a user only sees their own row.
-- select id from public.profiles where id = '<USER_B_UUID>';
-- expected: 0 rows

-- 2. Notifications are filtered by user_id = auth.uid().
-- select id from public.notifications where user_id = '<USER_B_UUID>';
-- expected: 0 rows

-- 3. Jobs are filtered by workspace membership, not a jobs.user_id column.
-- select id from public.jobs
--  where workspace_id in (
--    select workspace_id from public.workspace_members where user_id = '<USER_B_UUID>'
--  );
-- expected: 0 rows when user A is not a member of user B's workspace

-- 4. Editor export jobs are filtered by user_id.
-- select id from public.editor_export_jobs where user_id = '<USER_B_UUID>';
-- expected: 0 rows

-- 5. Editor uploads: user A cannot read user B objects.
-- select id from public.editor_uploads where user_id = '<USER_B_UUID>';
-- expected: 0 rows

-- 6. Storage objects in bucket editor are isolated by the first folder of
--    storage.objects.name (workspace id), via storage.foldername(storage.objects.name).
-- select name from storage.objects
--  where bucket_id = 'editor'
--    and (storage.foldername(storage.objects.name))[1] = '<USER_B_WORKSPACE_UUID>';
-- expected: 0 rows for user A

-- 7. Repeat steps 1-6 as user B against user A data.

-- Static policy inventory (safe to compare against pg_policies on a throwaway DB):
-- select tablename, policyname from pg_policies
--  where schemaname in ('public', 'storage')
--  order by tablename, policyname;
