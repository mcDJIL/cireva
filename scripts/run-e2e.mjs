// T19.3 E2E runner. Loads root .env (SEED_PASSWORD + Supabase) and runs Playwright.
// The Playwright config builds and serves a dedicated production server on :3101
// against the configured (hosted dev) Supabase. Real APIs only; no mocked data.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envFile = path.join(root, ".env");

if (!existsSync(envFile)) {
  console.error("[e2e] .env not found (needs SEED_PASSWORD + Supabase creds).");
  process.exit(1);
}

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && process.env.LOCALAPPDATA) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(process.env.LOCALAPPDATA, "ms-playwright");
}

// First non-flag arg is an optional spec filter (e.g. "public" -> public.spec.ts).
const argv = process.argv.slice(2);
const filter = argv[0] && !argv[0].startsWith("-") ? argv.shift() : null;
const spec = filter ? `tests/e2e/${filter}.spec.ts` : undefined;

const cli = path.join(root, "node_modules/@playwright/test/cli.js");
const args = [cli, "test", ...(spec ? [spec] : []), ...argv];
const result = spawnSync(process.execPath, ["--env-file", envFile, ...args], {
  cwd: root,
  stdio: "inherit",
  env: process.env,
  shell: false,
});

process.exit(result.status ?? 1);