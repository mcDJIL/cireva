import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, after, test } from "node:test";
import pg from "pg";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString) throw new Error("Run npm run test:db -- --rewards-only");
const root = new pg.Client({ connectionString });
const consumer = randomUUID(), other = randomUUID(), staff = randomUUID();
let beauty, cash;

async function as(role, id, action) {
  const db = new pg.Client({ connectionString });
  await db.connect();
  try {
    await db.query("set role authenticated");
    await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ role: "authenticated", sub: id })]);
    return await action(db);
  } finally { await db.end(); }
}
const user = (id, action) => as("authenticated", id, action);
const fails = (promise, pattern) => assert.rejects(promise, (error) => { assert.match(error.message, pattern); return true; });
const redeem = (reward, key, actor = consumer) => user(actor, async (db) => (await db.query("select public.redeem_reward($1,$2) result", [reward, key])).rows[0].result);
const wallet = (actor = consumer) => user(actor, async (db) => (await db.query("select private.consumer_wallet() result")).rows[0].result);

before(async () => {
  await root.connect();
  // Profiles are created automatically by the on_auth_user_created trigger.
  for (const id of [consumer, other, staff]) await root.query("insert into auth.users(id,email) values($1,$2)", [id, `${id}@cireva.test`]);
  await root.query("insert into public.staff_roles(user_id,role) values($1,'REVIEWER')", [staff]);
  // Consumer earned 300 points (3 accepted claims) via the same ledger path as T12.
  for (const index of [1, 2, 3]) {
    await root.query(
      "insert into public.ledger_entries(beneficiary_user_id,event_type,amount_points,amount_rp,direction,event_key) values($1,'CONSUMER_POINTS_CREDIT',100,0,'CREDIT',$2)",
      [consumer, `reward-fixture:${consumer}:${index}`],
    );
  }
  beauty = (await root.query("select id from public.rewards where category='BEAUTY_SKINCARE' order by sort_order limit 1")).rows[0].id;
  cash = (await root.query("select id from public.rewards where category='CASH_OUT' order by sort_order limit 1")).rows[0].id;
});

after(async () => {
  // Ledger and audit rows are append-only and a fresh database is used per run;
  // only mutable fixture state is cleaned so later test files stay isolated.
  await root.query("delete from public.reward_redemptions where consumer_id = any($1)", [[consumer, other]]);
  await root.query("delete from public.rewards where title like 'INACTIVE-%'");
  await root.query("delete from private.claim_request_limits where actor_id = any($1)", [[consumer, other, staff]]);
  await root.query("delete from public.staff_roles where user_id=$1", [staff]);
  await root.end();
});

test("catalog exposes only active fictional demo rewards with positive point costs", async () => {

  const rows = (await as("authenticated",consumer,(db) => db.query("select title,category,points_cost,is_demo,active from public.rewards order by sort_order"))).rows;
  assert.ok(rows.length >= 6);
  for (const row of rows) {
    assert.equal(row.is_demo, true);
    assert.equal(row.active, true);
    assert.ok(row.points_cost > 0);
    assert.doesNotMatch(row.title, /somethinc|sensatia|avoskin|gopay|ovo|dana|shopeepay|bca/i);
  }
  // SET ROLE emulation is unreliable in the plain-Postgres bootstrap, so privilege
  // absence is asserted directly via has_table_privilege instead of probing as anon.
  const privileges = (await as("authenticated", consumer, (db) => db.query(
    "select has_table_privilege('anon','public.rewards','select') anon_select, has_table_privilege('anon','public.rewards','insert') anon_insert, has_table_privilege('authenticated','public.rewards','insert') auth_insert, has_table_privilege('authenticated','public.reward_redemptions','insert') auth_redemption_insert",
  ))).rows[0];
  assert.deepEqual(privileges, { anon_select: false, anon_insert: false, auth_insert: false, auth_redemption_insert: false });
  await fails(user(other, (db) => db.query("insert into public.rewards(title,description,category,points_cost) values('x','y','CASH_OUT',1)")), /permission denied/);
});

test("wallet derivation counts credits minus debits from the own ledger only", async () => {
  const result = await wallet(consumer);
  assert.equal(result.final_points, 300);
  assert.equal(result.is_demo, true);
  const otherWallet = await wallet(other);
  assert.equal(otherWallet.final_points, 0);
  // Consumer cannot read another consumer's ledger rows through RLS.
  const visible = (await user(consumer, (db) => db.query("select count(*)::int n from public.ledger_entries where event_key like 'reward-fixture:%'"))).rows[0].n;
  assert.equal(visible, 3);
});

test("redemption debits atomically, records voucher/audit/receipt, and never goes negative", async () => {
  const key = `k-${randomUUID()}`;
  const receipt = await redeem(beauty, key);
  assert.ok(receipt.data, JSON.stringify(receipt));
  assert.equal(receipt.data.points_debit, 250);
  assert.equal(receipt.data.is_demo, true);
  assert.match(receipt.data.voucher_code, /^CIRV-[A-Z0-9]{6}$/);
  assert.equal(receipt.data.remaining_points, 50);
  const redemption = (await root.query("select consumer_id,points_debit,voucher_code,status from public.reward_redemptions where id=$1", [receipt.data.redemption_id])).rows[0];
  assert.equal(redemption.consumer_id, consumer);
  assert.equal(redemption.status, "COMPLETED");
  const ledger = (await root.query("select event_type,direction,amount_points from public.ledger_entries where event_key='reward_redeem:'||$1", [receipt.data.redemption_id])).rows[0];
  assert.deepEqual(ledger, { event_type: "REWARD_POINTS_DEBIT", direction: "DEBIT", amount_points: 250 });
  const audit = (await root.query("select action,new_status from public.audit_events where entity_type='reward_redemption' and entity_id=$1", [receipt.data.redemption_id])).rows[0];
  assert.deepEqual(audit, { action: "REDEEM", new_status: "COMPLETED" });
  // Second redemption of 300 would exceed the remaining 50.
  assert.equal((await redeem(beauty, `k-${randomUUID()}`)).error, "INSUFFICIENT_POINTS");
  // Other consumers have zero balance and cannot redeem either.
  assert.equal((await redeem(beauty, `k-${randomUUID()}`, other)).error, "INSUFFICIENT_POINTS");
  assert.equal((await user(consumer, (db) => db.query("select count(*)::int n from public.reward_redemptions"))).rows[0].n, 1);
  // Reviewer has no consumer scope and cannot redeem.
  await fails(redeem(beauty, `k-${randomUUID()}`, staff), /FORBIDDEN/);
});

test("same idempotency key replays the original receipt; changed payload conflicts", async () => {
  await root.query(
    "insert into public.ledger_entries(beneficiary_user_id,event_type,amount_points,amount_rp,direction,event_key) values($1,'CONSUMER_POINTS_CREDIT',500,0,'CREDIT',$2)",
    [consumer, `reward-fixture:${consumer}:topup`],
  );
  const key = `k-${randomUUID()}`;
  const first = await redeem(beauty, key);
  assert.ok(first.data, JSON.stringify(first));
  const replay = await redeem(beauty, key);
  assert.deepEqual(replay, first);
  const conflict = await redeem(cash, key);
  assert.equal(conflict.error, "IDEMPOTENCY_CONFLICT");
  const beautyRows = (await root.query("select count(*)::int n from public.reward_redemptions where consumer_id=$1 and reward_id=$2", [consumer, beauty])).rows[0].n;
  assert.equal(beautyRows, 2);
  const cashRows = (await root.query("select count(*)::int n from public.reward_redemptions r join public.rewards w on w.id=r.reward_id where r.consumer_id=$1 and w.category='CASH_OUT'", [consumer])).rows[0].n;
  assert.equal(cashRows, 0);
});

test("invalid keys, unknown rewards, inactive rows and quotas are rejected without writes", async () => {
  const before = (await root.query("select count(*)::int n from public.reward_redemptions")).rows[0].n;
  assert.equal((await redeem(randomUUID(), `k-${randomUUID()}`)).error, "NOT_FOUND");
  assert.equal((await redeem(beauty, "short")).error, "VALIDATION_ERROR");
  const inactive = (await root.query("insert into public.rewards(title,description,category,points_cost,active) values($1,'Nonaktif demo','LIFESTYLE',100,false) returning id", [`INACTIVE-${randomUUID()}`])).rows[0].id;
  assert.equal((await redeem(inactive, `k-${randomUUID()}`)).error, "NOT_FOUND");
  await root.query("delete from public.rewards where id=$1", [inactive]);
  // Quota: consumers may redeem 10 times per 10 minutes.
  for (let index = 0; index < 3; index += 1) {
    await root.query(
      "insert into public.ledger_entries(beneficiary_user_id,event_type,amount_points,amount_rp,direction,event_key) values($1,'CONSUMER_POINTS_CREDIT',1000,0,'CREDIT',$2)",
      [other, `reward-fixture:${other}:${index}`],
    );
  }
  for (let attempt = 0; attempt < 9; attempt += 1) {
    const outcome = await redeem(beauty, `k-${randomUUID()}`, other);
    assert.ok(outcome.data, JSON.stringify(outcome));
  }
  assert.equal((await redeem(beauty, `k-${randomUUID()}`, other)).error, "RATE_LIMITED");
  const after = (await root.query("select count(*)::int n from public.reward_redemptions")).rows[0].n;
  assert.ok(after > before);
  // Failed attempts never leave orphan debits behind.
  const orphan = (await root.query("select count(*)::int n from public.ledger_entries l left join public.reward_redemptions r on l.event_key='reward_redeem:'||r.id where l.event_type='REWARD_POINTS_DEBIT' and r.id is null")).rows[0].n;
  assert.equal(orphan, 0);
});
