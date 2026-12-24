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

const core = readFileSync(corePath, "utf8");
const editor = readFileSync(editorPath, "utf8");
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

const coreBody = stripSqlComments(core);
const editorBody = stripSqlComments(editor);

if (!coreBody.trim()) failures.push("core_schema.sql is empty after comments");
if (!editorBody.trim()) failures.push("editor_schema.sql is empty after comments");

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
  /create policy characters_delete_member[\s\S]*?is_workspace_member\(workspace_id\)/,
  "characters_delete_member filters by workspace membership",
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

if (editor.includes("storage.foldername(name)") && !editor.includes("storage.foldername(storage.objects.name)")) {
  failures.push(
    "editor_schema.sql: editor storage policy must qualify storage.objects.name",
  );
}

if (failures.length) {
  console.error("SQL static validation failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(
  `SQL static validation passed (${coreTables.length} core tables, ${editorTables.length} editor tables).`,
);
