#!/usr/bin/env node
/**
 * Static validation of Zyliad SQL snapshots.
 * Does not connect to Postgres or Supabase. Safe for CI.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const corePath = join(root, "backend", "supabase", "core_schema.sql");
const editorPath = join(root, "backend", "supabase", "editor_schema.sql");
const jobClaimPath = join(root, "backend", "supabase", "job_claim.sql");
const quotaPath = join(root, "backend", "supabase", "upload_quota.sql");
const creditPath = join(root, "backend", "supabase", "credit_atomicity.sql");
const webhookPath = join(root, "backend", "supabase", "webhook_processing.sql");

const core = readFileSync(corePath, "utf8");
const editor = readFileSync(editorPath, "utf8");
const jobClaim = readFileSync(jobClaimPath, "utf8");
const quota = readFileSync(quotaPath, "utf8");
const credit = readFileSync(creditPath, "utf8");
const webhook = readFileSync(webhookPath, "utf8");
const failures = [];

function mustContain(label, sql, needle) {
  if (!sql.includes(needle)) {
    failures.push(`${label}: missing ${JSON.stringify(needle)}`);
  }
}

function mustMatch(label, sql, pattern, description) {
  if (!pattern.test(sql)) {
    failures.push(`${label}: missing ${description}`);
  }
}

function balancedDollarQuotes(label, sql) {
  const tags = sql.match(/\$[A-Za-z0-9_]*\$/g) ?? [];
  const counts = new Map();
  for (const tag of tags) {
    counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  for (const [tag, count] of counts) {
    if (count % 2 !== 0) {
      failures.push(`${label}: unbalanced dollar-quote ${tag}`);
    }
  }
}

function stripSqlComments(sql) {
  return sql
    .replace(/--.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");
}

const coreTables = [
  "profiles",
  "workspaces",
  "workspace_members",
  "projects",
  "generations",
  "assets",
  "characters",
  "provider_jobs",
  "credit_ledger",
  "timelines",
  "outbox_events",
  "notifications",
  "jobs",
  "webhook_events",
  "series",
  "series_characters",
  "episodes",
  "episode_scenes",
  "series_memory",
];

const editorTables = ["editor_uploads", "editor_docs", "editor_export_jobs"];

balancedDollarQuotes("core_schema.sql", core);
balancedDollarQuotes("editor_schema.sql", editor);
balancedDollarQuotes("job_claim.sql", jobClaim);
balancedDollarQuotes("upload_quota.sql", quota);
balancedDollarQuotes("credit_atomicity.sql", credit);
balancedDollarQuotes("webhook_processing.sql", webhook);

const coreBody = stripSqlComments(core);
const editorBody = stripSqlComments(editor);
const quotaBody = stripSqlComments(quota);
const creditBody = stripSqlComments(credit);
const webhookBody = stripSqlComments(webhook);
const jobClaimBody = stripSqlComments(jobClaim);

if (!coreBody.trim()) failures.push("core_schema.sql is empty after comments");
if (!editorBody.trim()) failures.push("editor_schema.sql is empty after comments");
if (!quotaBody.trim()) failures.push("upload_quota.sql is empty after comments");
if (!creditBody.trim()) failures.push("credit_atomicity.sql is empty after comments");
if (!webhookBody.trim()) failures.push("webhook_processing.sql is empty after comments");
if (!jobClaimBody.trim()) failures.push("job_claim.sql is empty after comments");

for (const table of coreTables) {
  mustContain("core_schema.sql", core, `create table if not exists public.${table}`);
  mustMatch(
    "core_schema.sql",
    core,
    new RegExp(`alter table public\\.${table} enable row level security`, "i"),
    `RLS enabled on public.${table}`,
  );
}

for (const table of editorTables) {
  mustContain("editor_schema.sql", editor, `create table if not exists public.${table}`);
  mustMatch(
    "editor_schema.sql",
    editor,
    new RegExp(`alter table public\\.${table} enable row level security`, "i"),
    `RLS enabled on public.${table}`,
  );
}

mustContain("core_schema.sql", core, "create or replace function public.is_workspace_member");
mustContain("core_schema.sql", core, "create or replace function public.is_workspace_editor");
mustContain("core_schema.sql", core, "m.role in ('owner', 'editor')");
mustContain("core_schema.sql", core, "m.user_id = (select auth.uid())");
mustContain("core_schema.sql", core, "create policy jobs_select_member on public.jobs");
mustContain("core_schema.sql", core, "drop policy if exists jobs_insert_member on public.jobs");
mustContain("core_schema.sql", core, "drop policy if exists jobs_update_member on public.jobs");
mustContain("core_schema.sql", core, "grant select on public.jobs to authenticated");
mustContain("core_schema.sql", core, "create or replace function public.reserve_workspace_credits");
mustContain("core_schema.sql", core, "create or replace function public.append_workspace_credit");
if (core.includes("create policy jobs_insert_member on public.jobs")) {
  failures.push("core_schema.sql: authenticated must not insert jobs");
}
if (core.includes("create policy jobs_update_member on public.jobs")) {
  failures.push("core_schema.sql: authenticated must not update jobs");
}
mustMatch(
  "core_schema.sql",
  core,
  /create policy jobs_select_member[\s\S]*?is_workspace_member\(workspace_id\)/,
  "jobs_select_member filters by workspace membership (user_id via is_workspace_member)",
);
mustContain("core_schema.sql", core, "create policy profiles_select_own on public.profiles");
mustContain("core_schema.sql", core, "create policy notifications_select_own on public.notifications");
mustContain("core_schema.sql", core, "create policy characters_delete_member on public.characters");
mustMatch(
  "core_schema.sql",
  core,
  /create policy characters_delete_member[\s\S]*?is_workspace_editor\(workspace_id\)/,
  "characters_delete_member requires owner or editor role",
);
mustMatch(
  "core_schema.sql",
  core,
  /create policy projects_insert_member[\s\S]*?is_workspace_editor\(workspace_id\)/,
  "projects_insert_member requires owner or editor role",
);
mustMatch(
  "core_schema.sql",
  core,
  /create policy series_update_member[\s\S]*?is_workspace_editor\(workspace_id\)/,
  "series_update_member requires owner or editor role",
);
mustMatch(
  "core_schema.sql",
  core,
  /create policy episodes_delete_member[\s\S]*?is_workspace_editor\(workspace_id\)/,
  "episodes_delete_member requires owner or editor role",
);
mustMatch(
  "core_schema.sql",
  core,
  /create policy timelines_insert_member[\s\S]*?is_workspace_editor\(workspace_id\)/,
  "timelines_insert_member requires owner or editor role",
);
mustContain(
  "core_schema.sql",
  core,
  "grant select, insert, update, delete on public.characters to authenticated",
);
if (
  /grant select, insert, update on public\.characters to authenticated/.test(coreBody) &&
  !coreBody.includes("grant select, insert, update, delete on public.characters to authenticated")
) {
  failures.push(
    "core_schema.sql: authenticated needs GRANT DELETE on characters for delete_character",
  );
}

mustContain(
  "editor_schema.sql",
  editor,
  "storage.foldername(storage.objects.name)",
);
mustContain("editor_schema.sql", editor, "create policy editor_storage_owner on storage.objects");
mustMatch(
  "editor_schema.sql",
  editor,
  /create policy editor_storage_owner[\s\S]*?is_workspace_member\(w\.id\)/,
  "editor_storage_owner SELECT stays on workspace membership",
);
mustMatch(
  "editor_schema.sql",
  editor,
  /create policy editor_storage_insert[\s\S]*?is_workspace_editor\(w\.id\)/,
  "editor storage writes require owner or editor role",
);
mustContain("editor_schema.sql", editor, "create policy editor_export_jobs_select on public.editor_export_jobs");
mustMatch(
  "editor_schema.sql",
  editor,
  /create policy editor_export_jobs_select[\s\S]*?user_id = \(select auth\.uid\(\)\)/,
  "editor_export_jobs_select filters by user_id",
);
mustContain("editor_schema.sql", editor, "create or replace function public.claim_editor_export_job");
mustContain("editor_schema.sql", editor, "interval '12 minutes'");
mustContain("editor_schema.sql", editor, "for update skip locked");
mustContain("editor_schema.sql", editor, "and job.status = 'queued'");
mustMatch(
  "editor_schema.sql",
  editor,
  /claim_editor_export_job[\s\S]*workspace_members[\s\S]*user_id = job\.user_id/,
  "claim_editor_export_job requires the job user to be a workspace member",
);
mustMatch(
  "editor_schema.sql",
  editor,
  /claim_editor_export_job[\s\S]*g\.workspace_id = job\.workspace_id/,
  "claim_editor_export_job requires generation workspace to match the job",
);
mustContain("core_schema.sql", core, "create or replace function public.claim_queued_job");
mustContain("core_schema.sql", core, "grant execute on function public.claim_queued_job(text) to service_role");
mustContain("job_claim.sql", jobClaim, "create or replace function public.claim_queued_job");
mustContain("job_claim.sql", jobClaim, "for update skip locked");
mustContain("job_claim.sql", jobClaim, "and job.status = 'queued'");
mustContain("job_claim.sql", jobClaim, "grant execute on function public.claim_queued_job(text) to service_role");
mustMatch(
  "job_claim.sql",
  jobClaim,
  /g\.workspace_id = job\.workspace_id|g\.workspace_id = queued\.workspace_id/,
  "claim_queued_job requires generation workspace to match the job",
);

if (editor.includes("storage.foldername(name)") && !editor.includes("storage.foldername(storage.objects.name)")) {
  failures.push(
    "editor_schema.sql: editor storage policy must qualify storage.objects.name",
  );
}

mustContain(
  "upload_quota.sql",
  quota,
  "create table if not exists public.editor_upload_reservations",
);
mustMatch(
  "upload_quota.sql",
  quota,
  /alter table public\.editor_upload_reservations enable row level security/i,
  "RLS enabled on public.editor_upload_reservations",
);
mustContain(
  "upload_quota.sql",
  quota,
  "create or replace function public.reserve_editor_upload_quota",
);
mustContain(
  "upload_quota.sql",
  quota,
  "create or replace function public.release_editor_upload_quota",
);
mustContain("upload_quota.sql", quota, "v_max_files constant integer := 80");
mustContain("upload_quota.sql", quota, "v_max_bytes constant bigint := 512 * 1024 * 1024");
mustContain("upload_quota.sql", quota, "for update");
mustContain(
  "upload_quota.sql",
  quota,
  "grant execute on function public.reserve_editor_upload_quota(uuid, uuid, uuid, bigint)",
);
if (quotaBody.includes("grant execute on function public.reserve_editor_upload_quota")
    && /grant execute on function public\.reserve_editor_upload_quota[\s\S]*to authenticated/.test(quotaBody)) {
  failures.push("upload_quota.sql: reserve_editor_upload_quota must stay service_role only");
}

mustContain(
  "credit_atomicity.sql",
  credit,
  "create or replace function public.capture_generation_credits",
);
mustContain(
  "credit_atomicity.sql",
  credit,
  "create or replace function public.refund_generation_credits",
);
mustContain(
  "credit_atomicity.sql",
  credit,
  "grant execute on function public.capture_generation_credits(uuid, uuid, numeric, numeric)",
);
mustContain(
  "credit_atomicity.sql",
  credit,
  "grant execute on function public.refund_generation_credits(uuid, uuid, numeric)",
);
mustContain("credit_atomicity.sql", credit, "to service_role");
if (/grant execute on function public\.(capture|refund)_generation_credits[\s\S]*to authenticated/.test(creditBody)) {
  failures.push("credit_atomicity.sql: generation credit RPCs must stay service_role only");
}
if (/\bdrop\s+(table|function|column)\b/i.test(creditBody)) {
  failures.push("credit_atomicity.sql: must stay additive and must not drop objects");
}

mustContain("webhook_processing.sql", webhook, "add column if not exists status text");
mustContain("webhook_processing.sql", webhook, "webhook_events_status_check");
mustContain(
  "webhook_processing.sql",
  webhook,
  "check (status = any (array['processing'::text, 'processed'::text]))",
);
mustContain(
  "core_schema.sql",
  core,
  "check (status = any (array['processing'::text, 'processed'::text]))",
);
if (/\bdrop\s+(table|function|column)\b/i.test(webhookBody)) {
  failures.push("webhook_processing.sql: must stay additive and must not drop objects");
}
if (/\bdrop\s+(table|function|column)\b/i.test(jobClaimBody)) {
  failures.push("job_claim.sql: must stay additive and must not drop objects");
}
if (/\bdrop\s+(table|function|column)\b/i.test(quotaBody)) {
  failures.push("upload_quota.sql: must stay additive and must not drop objects");
}
if (/grant execute on function public\.claim_queued_job[\s\S]*to authenticated/.test(jobClaimBody)) {
  failures.push("job_claim.sql: claim_queued_job must stay service_role only");
}

if (failures.length) {
  console.error("SQL static validation failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(
  `SQL static validation passed (${coreTables.length} core tables, ${editorTables.length} editor tables).`,
);
