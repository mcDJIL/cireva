import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, after, test } from "node:test";
import pg from "pg";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString) throw new Error("Run npm run test:db");
const admin = new pg.Client({ connectionString });
const ids = Object.fromEntries(["owner", "other", "reviewer", "brand", "partner", "processor"].map((key) => [key, randomUUID()]));
const point = "30000000-0000-4000-8000-0000000000d1";
const product = "40000000-0000-4000-8000-000000000001";
let created;
let review;
let ownerPath;

async function as(role, user, action) {
  const db = new pg.Client({ connectionString });
  await db.connect();
  try {
    await db.query(`set role ${role}`);
    await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ role, sub: user })]);
    return await action(db);
  } finally { await db.end(); }
}
const user = (id, action) => as("authenticated", id, action);
async function stored(owner = ids.owner, overrides = {}) {
  const name = `${owner}/${randomUUID()}/${"a".repeat(64)}.webp`;
  await admin.query("insert into storage.objects(bucket_id,name,metadata) values ('claim-evidence',$1,$2)", [name, { mimetype: "image/webp", size: 120, ...overrides }]);
  return name;
}
async function create(owner = ids.owner, path = null, source = "CAMERA", atPoint = point) {
  const key = path ?? await stored(owner);
  return user(owner, async (db) => (await db.query("select public.create_claim($1,$2,$3) as result", [atPoint, key, source])).rows[0].result);
}
const mustFail = async (promise, message) => assert.rejects(promise, (error) => {
  assert.match(error.message, message); return true;
});

before(async () => {
  await admin.connect();
  for (const [label, id] of Object.entries(ids)) {
    await admin.query("insert into auth.users(id,email) values ($1,$2)", [id, `t08.${label}@cireva.test`]);
  }
  await admin.query("insert into public.staff_roles(user_id,role) values ($1,'REVIEWER')", [ids.reviewer]);
  for (const [label, org, role] of [
    ["brand", "00000000-0000-4000-8000-0000000000a1", "BRAND"],
    ["partner", "00000000-0000-4000-8000-0000000000b1", "PARTNER"],
    ["processor", "00000000-0000-4000-8000-0000000000c1", "PROCESSOR"],
  ]) await admin.query("insert into public.memberships(user_id,org_id,role) values ($1,$2,$3)", [ids[label], org, role]);
  ownerPath = await stored();
  created = await create(ids.owner, ownerPath);
  review = await create(ids.owner, null, "MANUAL_REVIEW");
  await admin.query("update public.claims set status = 'REVIEW_REQUIRED' where id = $1", [review.id]);
});
after(async () => {
  // Historical claims retain their users, but remove temporary role assignments
  // so other suites' foundation fixtures remain isolated.
  await admin.query("delete from public.memberships where user_id=any($1::uuid[])", [Object.values(ids)]);
  await admin.query("delete from public.staff_roles where user_id=any($1::uuid[])", [Object.values(ids)]);
  await admin.end();
});

test("create_claim derives owner, stores one SCANNED item and does not award credit", async () => {
  assert.equal(created.status, "SCANNED"); assert.equal(created.is_demo, true);
  const claim = (await admin.query("select * from public.claims where id=$1", [created.id])).rows[0];
  assert.equal(claim.consumer_id, ids.owner);
  assert.equal(claim.rate_snapshot, null); assert.equal(claim.expires_at, null);
  const image = (await admin.query("select * from public.claim_images where id=$1", [created.image_id])).rows[0];
  assert.equal(image.private_path, ownerPath); assert.equal(image.sha256, "a".repeat(64));
  assert.equal(image.capture_source, "CAMERA");
  assert.equal((await admin.query("select count(*)::int n from public.ledger_entries where claim_id=$1", [created.id])).rows[0].n, 0);
});

test("consumer RLS hides guessed claim/image IDs belonging to another user", async () => {
  await user(ids.other, async db => {
    for (const table of ["claims", "claim_images", "vision_results"]) {
      assert.equal((await db.query(`select * from public.${table}`)).rowCount, 0);
    }
  });
  assert.equal((await user(ids.owner, db => db.query("select * from public.claims where id=$1", [created.id]))).rowCount, 1);
});

test("anon cannot read claims, images or vision or invoke creation/quota RPCs", async () => {
  for (const table of ["claims", "claim_images", "vision_results"]) {
    await mustFail(as("anon", null, db => db.query(`select * from public.${table}`)), /permission denied/);
  }
  await mustFail(as("anon", null, db => db.query("select public.create_claim($1,$2,'CAMERA')", [point, ownerPath])), /permission denied/);
  await mustFail(as("anon", null, db => db.query("select public.consume_claim_request_slot('claim_upload')")), /permission denied/);
  await mustFail(user(null, db => db.query("select public.create_claim($1,$2,'CAMERA')", [point, ownerPath])), /AUTH_REQUIRED/);
});

test("brand, partner and processor cannot read raw claims/images or create consumer claims", async () => {
  for (const label of ["brand", "partner", "processor"]) {
    await user(ids[label], async db => {
      assert.equal((await db.query("select * from public.claims")).rowCount, 0);
      assert.equal((await db.query("select * from public.claim_images")).rowCount, 0);
    });
    await mustFail(create(ids[label]), /FORBIDDEN/);
  }
});

test("reviewer reads only current review queue and loses evidence access after decision", async () => {
  const visible = await user(ids.reviewer, db => db.query("select id from public.claims"));
  assert.deepEqual(visible.rows.map(row => row.id), [review.id]);
  assert.equal((await user(ids.reviewer, db => db.query("select * from public.claim_images where claim_id=$1", [review.id]))).rowCount, 1);
  await admin.query("update public.claims set status='AWAITING_CONFIRMATION' where id=$1", [review.id]);
  assert.equal((await user(ids.reviewer, db => db.query("select * from public.claim_images where claim_id=$1", [review.id]))).rowCount, 0);
  assert.equal((await user(ids.owner, db => db.query("select * from public.claim_images where claim_id=$1", [review.id]))).rowCount, 1);
});

test("clients cannot write claim status/owner, evidence, vision results or quota table", async () => {
  for (const sql of [
    "insert into public.claims(consumer_id,point_id) values ($1,$2)",
    "update public.claims set consumer_id=$1 where point_id=$2",
    "delete from public.claims where consumer_id=$1 and point_id=$2",
    "insert into public.claim_images(claim_id,private_path,sha256,capture_source) select id,'fake','fake','CAMERA' from public.claims where consumer_id=$1 and point_id=$2",
    "insert into public.vision_results(claim_id,source,decision,reasons) select id,'MANUAL_REVIEW','REVIEW','[]' from public.claims where consumer_id=$1 and point_id=$2",
  ]) await mustFail(user(ids.owner, db => db.query(sql, [ids.owner,point])), /permission denied/);
  await mustFail(user(ids.reviewer, db => db.query("update public.claims set status='READY_FOR_DROPOFF' where id=$1", [review.id])), /permission denied/);
  await mustFail(user(ids.owner, db => db.query("select * from private.claim_request_limits")), /permission denied/);
});

test("create rejects missing, other-owner, spoofed, oversized or inactive-point evidence", async () => {
  const missing = `${ids.owner}/${randomUUID()}/${"b".repeat(64)}.webp`;
  await mustFail(create(ids.owner, missing), /INVALID_IMAGE/);
  await mustFail(create(ids.other, ownerPath), /VALIDATION_ERROR/);
  await mustFail(create(ids.owner, await stored(ids.owner, { mimetype: "text/html" })), /INVALID_IMAGE/);
  await mustFail(create(ids.owner, await stored(ids.owner, { size: 5242881 })), /INVALID_IMAGE/);
  await mustFail(create(ids.owner, null, "CAMERA", randomUUID()), /NOT_FOUND/);
  await admin.query("update public.collection_points set active=false where id=$1", [point]);
  try { await mustFail(create(), /NOT_FOUND/); }
  finally { await admin.query("update public.collection_points set active=true where id=$1", [point]); }
});

test("duplicate object cannot create two claims; failed RPC rolls back the inserted claim", async () => {
  const count = (await admin.query("select count(*)::int n from public.claims")).rows[0].n;
  await mustFail(create(ids.owner, ownerPath), /DUPLICATE_REQUEST/);
  assert.equal((await admin.query("select count(*)::int n from public.claims")).rows[0].n, count);
});

test("concurrent creation on the same object yields exactly one claim/image", async () => {
  const key = await stored(ids.other);
  const results = await Promise.allSettled([create(ids.other,key), create(ids.other,key)]);
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  assert.equal((await admin.query("select * from public.claim_images where private_path=$1", [key])).rowCount, 1);
});

test("state guard blocks skipped states, terminal reopening and ownership changes", async () => {
  await mustFail(admin.query("update public.claims set status='COLLECTED' where id=$1", [created.id]), /INVALID_STATE/);
  await mustFail(admin.query("update public.claims set consumer_id=$1 where id=$2", [ids.other,created.id]), /CLAIM_IDENTITY_IMMUTABLE/);
  const terminal = await create();
  await admin.query("update public.claims set status='REVIEW_REQUIRED' where id=$1", [terminal.id]);
  await admin.query("update public.claims set status='REJECTED' where id=$1", [terminal.id]);
  await mustFail(admin.query("update public.claims set status='SCANNED' where id=$1", [terminal.id]), /INVALID_STATE/);
  assert.equal((await admin.query("select version from public.claims where id=$1", [terminal.id])).rows[0].version, 3);
});

test("future confirmed states require fields, and confirmed snapshot/expiry are immutable", async () => {
  const item = await create();
  await admin.query("update public.claims set status='AWAITING_CONFIRMATION' where id=$1", [item.id]);
  await mustFail(admin.query("update public.claims set status='READY_FOR_DROPOFF' where id=$1", [item.id]), /claims_confirmed_fields/);
  const rate = (await admin.query("select id from public.campaign_rates where product_id=$1 limit 1", [product])).rows[0].id;
  await admin.query("update public.claims set product_id=$1,campaign_rate_id=$2,rate_snapshot='{}',expires_at=now()+interval '24 hours',status='READY_FOR_DROPOFF' where id=$3", [product,rate,item.id]);
  await mustFail(admin.query("update public.claims set rate_snapshot=$1 where id=$2", [{ changed: true },item.id]), /CLAIM_SNAPSHOT_IMMUTABLE/);
  await mustFail(admin.query("update public.claims set expires_at=now()+interval '48 hours' where id=$1", [item.id]), /CLAIM_SNAPSHOT_IMMUTABLE/);
});

test("review schema validates eligible candidates, reasons and privileged actor; attempts append-only", async () => {
  const insert = (candidates, source, decision, reasons, actor) => admin.query(
    "insert into public.vision_results(claim_id,candidates,source,decision,reasons,reviewed_by) values ($1,$2,$3,$4,$5,$6) returning id",
    [created.id, JSON.stringify(candidates), source, decision, JSON.stringify(reasons), actor]);
  await mustFail(insert([{product_id:randomUUID()}], "VISION_MODEL", "SUGGEST", [], null), /INVALID_CANDIDATE/);
  await mustFail(insert([{product_id:product}], "MANUAL_REVIEW", "APPROVE", ["checked"], ids.owner), /FORBIDDEN/);
  await mustFail(insert([], "MANUAL_REVIEW", "REJECT", [], ids.reviewer), /vision_reject_reason/);
  await mustFail(insert([], "MANUAL_REVIEW", "REVIEW", [123], null), /INVALID_REVIEW_REASON/);
  const attempt = await insert([{product_id:product}], "VISION_MODEL", "SUGGEST", [], null);
  await mustFail(admin.query("update public.vision_results set confidence=1 where id=$1", [attempt.rows[0].id]), /EVIDENCE_APPEND_ONLY/);
  await mustFail(admin.query("delete from public.vision_results where id=$1", [attempt.rows[0].id]), /EVIDENCE_APPEND_ONLY/);
  await mustFail(admin.query("delete from public.claim_images where claim_id=$1", [created.id]), /EVIDENCE_APPEND_ONLY/);
});

test("private storage exposes only committed owner evidence; no direct writes/list for outsiders", async () => {
  assert.equal((await admin.query("select public from storage.buckets where id='claim-evidence'")).rows[0].public, false);
  assert.equal((await user(ids.owner, db => db.query("select * from storage.objects where name=$1", [ownerPath]))).rowCount, 1);
  for (const role of ["anon", "authenticated"]) {
    assert.equal((await as(role, ids.other, db => db.query("select * from storage.objects where name=$1", [ownerPath]))).rowCount, 0);
    await mustFail(as(role, ids.owner, db => db.query("insert into storage.objects(bucket_id,name) values ('claim-evidence','fake')")), /row-level security/);
  }
  assert.equal((await user(ids.owner, db => db.query("delete from storage.objects where name=$1", [ownerPath]))).rowCount, 0);
  assert.equal((await user(ids.owner, db => db.query("update storage.objects set metadata='{}' where name=$1", [ownerPath]))).rowCount, 0);
  const orphan = await stored();
  assert.equal((await user(ids.owner, db => db.query("select * from storage.objects where name=$1", [orphan]))).rowCount, 0);
});

test("durable upload quota limits concurrent attempts and cannot be reset by the caller", async () => {
  const attempts = await Promise.all(Array.from({ length: 12 }, () => user(ids.other, async db =>
    (await db.query("select public.consume_claim_request_slot('claim_upload') allowed")).rows[0].allowed)));
  assert.equal(attempts.filter(Boolean).length, 10);
  await mustFail(user(ids.other, db => db.query("select public.consume_claim_request_slot('anything')")), /FORBIDDEN/);
  await mustFail(user(ids.brand, db => db.query("select public.consume_claim_request_slot('claim_upload')")), /FORBIDDEN/);
});

test("RPC creation quota cannot be bypassed by skipping the HTTP upload limiter", async () => {
  const count = (await admin.query("select count(*)::int n from public.claims where consumer_id=$1", [ids.owner])).rows[0].n;
  for (let index = count; index < 10; index++) await create();
  await mustFail(create(), /RATE_LIMITED/);
  assert.equal((await admin.query("select count(*)::int n from public.claims where consumer_id=$1", [ids.owner])).rows[0].n, 10);
});
