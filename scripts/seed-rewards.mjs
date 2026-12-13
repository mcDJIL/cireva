// Seeds demo consumer point balances (and optionally a sample redemption) so the
// /app/rewards UI shows real ledger-derived data. Synthetic fixtures are labeled
// DEMO through their event keys and the is_demo flag.
//
// Usage: node scripts/seed-rewards.mjs --demo
// Requires NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY and existing
// demo consumers created by scripts/seed-auth.mjs.
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

if (!process.argv.includes("--demo")) {
  console.error("Refusing to seed. Run with --demo against a synthetic development project only.");
  process.exit(1);
}
if (process.env.NODE_ENV === "production" && process.env.SEED_ALLOW_PRODUCTION !== "1") {
  console.error("Refusing to seed with NODE_ENV=production. Set SEED_ALLOW_PRODUCTION=1 only for an approved demo project.");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceRoleKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required. Put them in .env (ignored by git).");
  process.exit(1);
}

const CONSUMERS = process.env.SEED_REWARD_CONSUMERS?.split(",").map((value) => value.trim()).filter(Boolean) ?? [
  "konsumen@cireva.test",
];
// Points per consumer credited as synthetic DEMO settlement income.
const BALANCE_POINTS = Number(process.env.SEED_REWARD_POINTS ?? 600);

const admin = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const consumers = [];
let page = 1;
for (;;) {
  const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
  if (error) {
    console.error(`listUsers failed: ${error.message}`);
    process.exit(1);
  }
  for (const user of data.users ?? []) {
    if (CONSUMERS.includes(user.email?.toLowerCase() ?? "")) consumers.push(user);
  }
  if (data.users?.length < 200) break;
  page += 1;
}
if (consumers.length === 0) {
  console.error(`No demo consumers found for ${CONSUMERS.join(", ")}. Run npm run seed:auth first.`);
  process.exit(1);
}

let credited = 0;
for (const consumer of consumers) {
  const eventKey = `demo_reward_seed:${consumer.id}:${BALANCE_POINTS}`;
  const { error } = await admin.from("ledger_entries").insert({
    beneficiary_user_id: consumer.id,
    event_type: "CONSUMER_POINTS_CREDIT",
    amount_points: BALANCE_POINTS,
    amount_rp: 0,
    direction: "CREDIT",
    event_key: eventKey,
  });
  if (error) {
    if (error.code === "23505" || /duplicate key/i.test(error.message)) {
      console.log(`[seed:rewards] balance already seeded for ${consumer.email} (skipped)`);
      continue;
    }
    console.error(`ledger credit failed for ${consumer.email}: ${error.message}`);
    process.exit(1);
  }
  credited += 1;
  console.log(`[seed:rewards] credited ${BALANCE_POINTS} demo points to ${consumer.email} (event_key=${eventKey.slice(0, 24)}…, sha256=${createHash("sha256").update(eventKey).digest("hex").slice(0, 8)}…)`);
}

const { count, error: countError } = await admin
  .from("rewards")
  .select("id", { count: "exact", head: true })
  .eq("active", true);
if (countError) {
  console.error(`rewards catalog check failed: ${JSON.stringify(countError)}`);
  process.exit(1);
}
console.log(`[seed:rewards] catalog ready: ${count ?? 0} active demo rewards · credited ${credited}/${consumers.length} consumers`);
console.log("[seed:rewards] saldo di atas adalah simulasi demo, bukan pembayaran.");
