import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const generateTypes = process.argv.includes("--types");
const skipTests = process.argv.includes("--skip-tests");
const recognitionOnly = process.argv.includes("--recognition-only");
const qrOnly = process.argv.includes("--qr-only");
const verificationOnly = process.argv.includes("--verification-only");
const batchOnly = process.argv.includes("--batch-only");
const brandOnly = process.argv.includes("--brand-only");
const financeOnly = process.argv.includes("--finance-only");
const rewardsOnly = process.argv.includes("--rewards-only");
const partnerOnly = process.argv.includes("--partner-only");
const adminOnly = process.argv.includes("--admin-only");
const applicationsOnly = process.argv.includes("--applications-only");

function findBinary(name) {
  const executable = process.platform === "win32" ? `${name}.exe` : name;

  if (process.env.PG_BIN) {
    const candidate = path.join(process.env.PG_BIN, executable);
    if (existsSync(candidate)) return candidate;
  }

  const locator = process.platform === "win32" ? "where" : "which";
  const direct = spawnSync(locator, [name], { encoding: "utf8" });
  if (direct.status === 0) {
    const first = direct.stdout.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
    if (first) return first;
  }

  const psql = spawnSync(locator, ["psql"], { encoding: "utf8" });
  if (psql.status === 0) {
    const psqlPath = psql.stdout.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
    if (psqlPath) {
      const candidate = path.join(path.dirname(psqlPath), executable);
      if (existsSync(candidate)) return candidate;
    }
  }

  throw new Error(
    `PostgreSQL binary "${name}" not found. Install PostgreSQL or set PG_BIN to its bin directory.`,
  );
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close(() => reject(new Error("Could not allocate a local port.")));
        return;
      }
      server.close(() => resolve(address.port));
    });
  });
}

const initdb = findBinary("initdb");
const pgCtl = findBinary("pg_ctl");
const createdb = findBinary("createdb");
const psql = findBinary("psql");

const port = await getFreePort();
const dataDir = mkdtempSync(path.join(os.tmpdir(), "cireva-pg-"));
const logPath = path.join(dataDir, "postgres.log");
const database = "cireva_test";
const psqlArgs = [
  "-h",
  "127.0.0.1",
  "-p",
  String(port),
  "-U",
  "postgres",
  "-d",
  database,
  "-v",
  "ON_ERROR_STOP=1",
  "-X",
];

let serverStarted = false;

try {
  console.log(`[test:db] initdb ${dataDir}`);
  execFileSync(
    initdb,
    ["-D", dataDir, "-U", "postgres", "-A", "trust", "--encoding=UTF8", "--locale=C"],
    { stdio: "inherit" },
  );

  console.log(`[test:db] starting PostgreSQL on 127.0.0.1:${port}`);
  execFileSync(
    pgCtl,
    [
      "-D",
      dataDir,
      "-o",
      `-p ${port} -c listen_addresses=127.0.0.1`,
      "-l",
      logPath,
      "-w",
      "start",
    ],
    { stdio: "inherit" },
  );
  serverStarted = true;

  execFileSync(
    createdb,
    ["-h", "127.0.0.1", "-p", String(port), "-U", "postgres", database],
    { stdio: "inherit" },
  );

  console.log("[test:db] applying Supabase-compatible bootstrap");
  execFileSync(psql, [...psqlArgs, "-f", path.join(repoRoot, "tests/sql/bootstrap_supabase.sql")], {
    stdio: "inherit",
  });

  const migrationsDir = path.join(repoRoot, "supabase/migrations");
  const migrations = readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  for (const migration of migrations) {
    console.log(`[test:db] applying ${migration}`);
    execFileSync(psql, [...psqlArgs, "-f", path.join(migrationsDir, migration)], {
      stdio: "inherit",
    });
  }

  const databaseUrl = `postgresql://postgres@127.0.0.1:${port}/${database}`;

  console.log("[test:db] applying supabase/seed.sql");
  execFileSync(psql, [...psqlArgs, "-f", path.join(repoRoot, "supabase/seed.sql")], {
    stdio: "inherit",
  });

  if (generateTypes) {
    console.log("[test:db] generating apps/web/lib/db/types.ts");
    const npx = process.platform === "win32" ? "npx.cmd" : "npx";
    const types = execFileSync(
      npx,
      [
        "supabase",
        "gen",
        "types",
        "typescript",
        `--remote=${databaseUrl}`,
        "--schema",
        "public",
      ],
      {
        cwd: repoRoot,
        encoding: "utf8",
        shell: true,
        stdio: ["ignore", "pipe", "inherit"],
      },
    );
    const marker = "export type Json";
    const start = types.indexOf(marker);
    if (start === -1) {
      throw new Error("Supabase type generation did not return a TypeScript schema.");
    }
    const typesDir = path.join(repoRoot, "apps/web/lib/db");
    mkdirSync(typesDir, { recursive: true });
    writeFileSync(path.join(typesDir, "types.ts"), types.slice(start));
  }

  if (!skipTests) {
    const focused = recognitionOnly ? "recognition" : qrOnly ? "qr" : verificationOnly ? "verification" : batchOnly ? "settlement" : brandOnly ? "z-brand" : financeOnly ? "z-finance" : rewardsOnly ? "rewards" : partnerOnly ? "partner" : adminOnly ? "admin" : applicationsOnly ? "applications" : null;
    const testFiles = focused ? [`tests/integration/${focused}.test.mjs`] : [
      "tests/integration/rls.test.mjs", "tests/integration/catalog.test.mjs", "tests/integration/claims.test.mjs",
      "tests/integration/recognition.test.mjs", "tests/integration/qr.test.mjs", "tests/integration/verification.test.mjs",
      "tests/integration/settlement.test.mjs", "tests/integration/partner.test.mjs", "tests/integration/admin.test.mjs", "tests/integration/applications.test.mjs", "tests/integration/rewards.test.mjs",
      "tests/integration/z-brand.test.mjs", "tests/integration/z-finance.test.mjs",
    ];
    console.log(focused ? `[test:db] running focused ${focused} checks` : "[test:db] running integration tests");
    execFileSync(
      process.execPath,
      ["--test", "--test-concurrency=1", ...testFiles],
      {
        cwd: repoRoot,
        stdio: "inherit",
        env: {
          ...process.env,
          TEST_DATABASE_URL: databaseUrl,
        },
      },
    );
  }
} finally {
  if (serverStarted) {
    try {
      execFileSync(pgCtl, ["-D", dataDir, "-m", "fast", "-w", "stop"], { stdio: "inherit" });
    } catch (error) {
      console.error(`[test:db] could not stop PostgreSQL: ${error.message}`);
    }
  }
  rmSync(dataDir, { recursive: true, force: true });
}
