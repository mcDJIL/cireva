import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, after, test } from "node:test";
import pg from "pg";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString) throw new Error("Run npm run test:db -- --recognition-only");
const root = new pg.Client({ connectionString });
const owner = randomUUID(), other = randomUUID(), reviewer = randomUUID();
const point = "30000000-0000-4000-8000-0000000000d1", product = "40000000-0000-4000-8000-000000000001";

async function as(role, id, action) {
  const db = new pg.Client({ connectionString }); await db.connect();
  try {
    await db.query(`set role ${role}`);
    await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ role, sub: id })]);
    return await action(db);
  } finally { await db.end(); }
}
const user = (id, action) => as("authenticated", id, action);
const fails = (promise, pattern) => assert.rejects(promise, error => { assert.match(error.message, pattern); return true; });
async function create() {
  const path = `${owner}/${randomUUID()}/${"a".repeat(64)}.webp`;
  await root.query("insert into storage.objects(bucket_id,name,metadata) values ('claim-evidence',$1,'{\"mimetype\":\"image/webp\",\"size\":120}')", [path]);
  return user(owner, async db => (await db.query("select public.create_claim($1,$2,'CAMERA') result", [point,path])).rows[0].result);
}
const begin = id => user(owner, async db => (await db.query("select public.begin_claim_identification($1) result", [id])).rows[0].result);
const result = (decision = "SUGGEST", candidates = [{ product_id: product }]) => ({ decision, source: "VISION_MODEL", model_version: "essential-test", candidates, reasons: decision === "REVIEW" ? ["vision_timeout"] : [] });
async function finish(id, lease, payload = result()) {
  return as("service_role", null, async db => (await db.query("select public.record_vision_result($1,$2,$3,$4,$5) result", [id,owner,lease.lease_id,lease.version,payload])).rows[0].result);
}
const review = (id, decision, sku = product, reason = "Verified catalog packaging") => user(reviewer, async db =>
  (await db.query("select public.review_claim($1,$2,$3,$4) result", [id,decision,sku,reason])).rows[0].result);

before(async () => {
  await root.connect();
  for (const id of [owner,other,reviewer]) await root.query("insert into auth.users(id,email) values ($1,'recognition@cireva.test')", [id]);
  await root.query("insert into public.staff_roles(user_id,role) values ($1,'ADMIN')", [reviewer]);
});
after(async () => { await root.query("delete from public.staff_roles where user_id=$1", [reviewer]); await root.end(); });

test("identification RPC enforces ownership and trusted recording; recognition grants no QR/credit", async () => {
  const claim = await create(), lease = await begin(claim.id);
  await fails(user(other, db => db.query("select public.begin_claim_identification($1)", [claim.id])), /NOT_FOUND/);
  await fails(user(owner, db => db.query("select public.record_vision_result($1,$2,$3,$4,$5)", [claim.id,owner,lease.lease_id,lease.version,result()])), /permission denied/);
  await fails(as("anon", null, db => db.query("select public.begin_claim_identification($1)", [claim.id])), /permission denied/);
  const receipt = await finish(claim.id, lease);
  assert.equal(receipt.status, "AWAITING_CONFIRMATION"); assert.equal(receipt.candidates[0].product_id, product);
  assert.equal(receipt.candidates[0].confidence, null); assert.equal(receipt.token, undefined);
  assert.equal((await begin(claim.id)).result.status, receipt.status);
  const row = (await root.query("select rate_snapshot,expires_at,product_id from public.claims where id=$1", [claim.id])).rows[0];
  assert.deepEqual(row, { rate_snapshot: null, expires_at: null, product_id: null });
  assert.equal((await root.query("select count(*)::int n from public.ledger_entries where claim_id=$1", [claim.id])).rows[0].n, 0);
});

test("concurrent identify calls get only one active lease and stale lease cannot write", async () => {
  const claim = await create();
  const attempts = await Promise.allSettled([begin(claim.id),begin(claim.id)]);
  assert.equal(attempts.filter(item => item.status === "fulfilled").length, 1);
  assert.match(attempts.find(item => item.status === "rejected").reason.message, /IDENTIFICATION_IN_PROGRESS/);
  const oldLease = attempts.find(item => item.status === "fulfilled").value;
  await root.query("update private.claim_identification_leases set expires_at=now()-interval '1 second' where claim_id=$1", [claim.id]);
  const newLease = await begin(claim.id);
  await fails(finish(claim.id,oldLease), /VERSION_CONFLICT/);
  const discarded = await finish(claim.id,newLease,result("REVIEW",[]));
  assert.equal(discarded.status, "DISCARDED");
  assert.equal((await root.query("select count(*)::int n from public.claims where id=$1", [claim.id])).rows[0].n, 0);
  assert.equal((await root.query("select count(*)::int n from public.claim_images where claim_id=$1", [claim.id])).rows[0].n, 0);
});

test("unknown/timeout discards the claim; reviewer approve path stays provisioned for queue rows", async () => {
  const claim = await create(), lease = await begin(claim.id);
  const receipt = await finish(claim.id,lease,result("REVIEW",[]));
  assert.equal(receipt.status, "DISCARDED");
  assert.equal((await root.query("select count(*)::int n from public.claims where id=$1", [claim.id])).rows[0].n, 0);
  await fails(review(claim.id,"APPROVE"), /NOT_FOUND/);
  // Reviewer capability is exercised against a legacy/manually seeded queue row.
  const queued = (await root.query("insert into public.claims(consumer_id,point_id,status) values ($1,$2,'REVIEW_REQUIRED') returning id", [owner,point])).rows[0].id;
  await fails(user(owner, db => db.query("select public.review_claim($1,'APPROVE',$2,'x')", [queued,product])), /FORBIDDEN/);
  await fails(user(other, db => db.query("select * from private.claim_identification_leases")), /permission denied/);
  const approved = await review(queued,"APPROVE");
  assert.equal(approved.status,"AWAITING_CONFIRMATION"); assert.equal(approved.source,"MANUAL_REVIEW");
  const late = await finish(queued,lease,result());
  assert.equal(late.source,"MANUAL_REVIEW"); assert.equal(late.status,"AWAITING_CONFIRMATION");
  assert.equal((await root.query("select count(*)::int n from public.vision_results where claim_id=$1", [queued])).rows[0].n,1);
});

test("ineligible or invented candidates are discarded without a review queue entry", async () => {
  const claim = await create(), lease = await begin(claim.id);
  await root.query("update public.products set eligible=false where id=$1", [product]);
  try {
    const receipt = await finish(claim.id,lease);
    assert.equal(receipt.status,"DISCARDED"); assert.deepEqual(receipt.candidates,[]);
    assert.deepEqual(receipt.reasons,["vision_candidate_ineligible"]);
    assert.equal((await root.query("select count(*)::int n from public.claims where id=$1", [claim.id])).rows[0].n, 0);
    await fails(review(claim.id,"APPROVE"),/NOT_FOUND/);
  } finally { await root.query("update public.products set eligible=true where id=$1", [product]); }
  const queued = (await root.query("insert into public.claims(consumer_id,point_id,status) values ($1,$2,'REVIEW_REQUIRED') returning id", [owner,point])).rows[0].id;
  await fails(review(queued,"APPROVE",randomUUID()),/INVALID_CANDIDATE/);
  const rejected = await review(queued,"REJECT",null,"Item outside eligible catalog");
  assert.equal(rejected.status,"REJECTED"); assert.deepEqual(rejected.candidates,[]);
  await fails(review(queued,"APPROVE"),/INVALID_STATE/);
  const unknown = await create(), unknownLease = await begin(unknown.id);
  assert.equal((await finish(unknown.id,unknownLease,result("SUGGEST",[{ product_id: randomUUID() }]))).status,"DISCARDED");
});

test("review RPC validates body even when bypassing HTTP; reviewer cannot issue ready state", async () => {
  const claimId = (await root.query("insert into public.claims(consumer_id,point_id,status) values ($1,$2,'REVIEW_REQUIRED') returning id", [owner,point])).rows[0].id;
  await fails(review(claimId,"READY_FOR_DROPOFF"),/VALIDATION_ERROR/);
  await fails(review(claimId,"REJECT",null,""),/VALIDATION_ERROR/);
  await fails(review(claimId,"REJECT",product,"invalid combination"),/VALIDATION_ERROR/);
  assert.equal((await root.query("select status from public.claims where id=$1", [claimId])).rows[0].status,"REVIEW_REQUIRED");
});

test("DB quotas bound recognition and review operations, including direct RPC callers", async () => {
  await root.query("insert into private.claim_request_limits(actor_id,operation,window_start,attempts) values ($1,'claim_identify',now(),10) on conflict(actor_id,operation) do update set window_start=now(),attempts=10", [owner]);
  const claim = await create();
  await fails(begin(claim.id),/RATE_LIMITED/);
  await root.query("insert into private.claim_request_limits(actor_id,operation,window_start,attempts) values ($1,'review_decision',now(),30) on conflict(actor_id,operation) do update set window_start=now(),attempts=30", [reviewer]);
  await fails(review(claim.id,"APPROVE"),/RATE_LIMITED/);
  await fails(user(other, db => db.query("select public.consume_claim_request_slot('review_read')")),/FORBIDDEN/);
});
