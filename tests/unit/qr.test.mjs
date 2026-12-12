import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { generateDropoffToken, hashDropoffToken, dropoffTokenSchema, confirmClaimSchema, lookupDropoffSchema, emptyReissueSchema, confirmClaim, reissueDropoffToken, lookupDropoff } from "../../apps/web/lib/claims/qr.ts";
import { withClaimExpiry } from "../../apps/web/lib/claims/expiry.ts";

test("QR secrets are canonical 256-bit random values, hashes are deterministic, input is strict", () => {
  const tokens = Array.from({ length: 32 }, generateDropoffToken);
  assert.equal(new Set(tokens.map(item => item.token)).size, 32);
  for (const { token, hash } of tokens) {
    assert.equal(dropoffTokenSchema.safeParse(token).success, true); assert.equal(token.length, 43);
    assert.match(hash, /^[0-9a-f]{64}$/); assert.equal(hashDropoffToken(token), hash);
  }
  for (const value of ["123456", "https://app.test/?token=x", "a".repeat(42), "A".repeat(42) + "B", " " + tokens[0].token]) assert.equal(dropoffTokenSchema.safeParse(value).success, false);
  assert.equal(confirmClaimSchema.safeParse({ candidate_id: randomUUID(), points_award: 999 }).success, false);
  assert.equal(lookupDropoffSchema.safeParse({ token: tokens[0].token, point_id: randomUUID() }).success, false);
  assert.equal(emptyReissueSchema.safeParse({ token: tokens[0].token }).success, false);
});

test("confirmation/reissue pass only hashes to SQL and return a secret only after a valid receipt", async () => {
  const id = randomUUID(), product = randomUUID(); let captured;
  const receipt = { claim_id: id, status: "READY_FOR_DROPOFF", token_expires_at: "2026-12-13T01:30:00Z", claim_expires_at: "2026-12-14T01:00:00Z", pending_points: 40, is_demo: true };
  const db = { rpc: async (name, args) => { captured = { name, args }; return { data: { data: receipt }, error: null }; } };
  for (const issue of [() => confirmClaim(db,id,product), () => reissueDropoffToken(db,id)]) {
    const response = await issue();
    assert.equal(response.token, response.qr_payload); assert.equal(response.pending_points, 40);
    assert.equal(captured.args.p_token_hash, hashDropoffToken(response.token));
    assert.equal(JSON.stringify(captured).includes(response.token), false); assert.equal(captured.args.p_claim_id,id);
    assert.equal(response.token_hash,undefined);
  }
  const denied = { rpc: async () => ({ data: { error: "CLAIM_EXPIRED" }, error: null }) };
  await assert.rejects(reissueDropoffToken(denied,id), error => error.code === "CLAIM_EXPIRED");
  const poisoned = { rpc: async () => ({ data: { data: { ...receipt, consumer_id: randomUUID() } }, error: null }) };
  await assert.rejects(confirmClaim(poisoned,id,product), error => error.code === "SERVICE_UNAVAILABLE");
});

test("lookup hashes a validated bearer token and preserves scoped denial codes", async () => {
  const secret = generateDropoffToken(); let captured;
  await assert.rejects(lookupDropoff({ rpc: async (_name,args) => { captured=args; return { data: { error: "TOKEN_REVOKED" }, error: null }; } },secret.token), error => error.code === "TOKEN_REVOKED");
  assert.deepEqual(captured,{ p_token_hash: secret.hash });
  await assert.rejects(lookupDropoff({ rpc: async () => assert.fail("invalid secret must not reach SQL") },"weak-code"), error => error.code === "VALIDATION_ERROR");
});

test("claim expiry is derived only from the claim deadline, never token expiry or other states", () => {
  const now=Date.parse("2026-12-13T01:00:00Z");
  assert.equal(withClaimExpiry({ status:"READY_FOR_DROPOFF",expires_at:"2026-12-13T00:59:59Z" },now).status,"EXPIRED");
  assert.equal(withClaimExpiry({ status:"READY_FOR_DROPOFF",expires_at:"2026-12-13T01:00:00Z" },now).status,"EXPIRED");
  assert.equal(withClaimExpiry({ status:"READY_FOR_DROPOFF",expires_at:"2026-12-14T01:00:00Z" },now).status,"READY_FOR_DROPOFF");
  assert.equal(withClaimExpiry({ status:"COLLECTED",expires_at:"2026-12-13T00:59:59Z" },now).status,"COLLECTED");
});
