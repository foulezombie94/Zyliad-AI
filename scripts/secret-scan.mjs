#!/usr/bin/env node
/**
 * Fail if tracked files look like committed secrets.
 * Prints file paths and rule names only — never secret values.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const tracked = execFileSync("git", ["ls-files", "-z"], { encoding: "buffer" })
  .toString("utf8")
  .split("\0")
  .filter(Boolean);

const forbiddenNames = new Set([
  ".env",
  ".env.local",
  ".env.production",
  ".env.development",
  "id_rsa",
  "id_ed25519",
  "id_ecdsa",
]);

const forbiddenSuffixes = [".pem", ".p12", ".pfx", ".key"];
const skipContent = new Set([".env.example"]);

const contentRules = [
  { name: "private-key-block", pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/ },
  { name: "aws-access-key-id", pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "supabase-service-role-jwt-assignment", pattern: /SUPABASE_SECRET_KEY\s*=\s*['"]?eyJ/ },
];

const findings = [];

for (const file of tracked) {
  const name = basename(file);
  if (forbiddenNames.has(name) || forbiddenSuffixes.some((suffix) => name.endsWith(suffix))) {
    findings.push(`${file}: forbidden tracked filename`);
    continue;
  }
  if (file.endsWith(".env") || file.endsWith(".env.local")) {
    findings.push(`${file}: committed env file`);
    continue;
  }
  if (skipContent.has(name) || name.endsWith(".png") || name.endsWith(".jpg") || name.endsWith(".webp")) {
    continue;
  }
  if (file.includes("pnpm-lock.yaml") || file.includes("package-lock.json")) {
    continue;
  }
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  if (text.includes("\0")) continue;
  for (const rule of contentRules) {
    if (rule.pattern.test(text)) {
      findings.push(`${file}: ${rule.name}`);
    }
  }
}

if (findings.length) {
  console.error("Secret scan failed (values omitted):");
  for (const finding of findings) console.error(`- ${finding}`);
  process.exit(1);
}

console.log(`Secret scan passed (${tracked.length} tracked files).`);
