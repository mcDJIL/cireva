import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { test } from "node:test";
import sharp from "sharp";
import { createRemoteVisionProvider, isAllowedRemoteUrl } from "../../apps/web/lib/vision/remote-provider.ts";
import { getVisionProvider } from "../../apps/web/lib/vision/index.ts";
import { createLocalVisionProvider } from "../../apps/web/lib/vision/local-provider.ts";
import { identifyClaim } from "../../apps/web/lib/claims/recognition.ts";
import { reviewDecisionSchema } from "../../apps/web/lib/claims/recognition-validation.ts";
import { readClaimJson } from "../../apps/web/lib/claims/request.ts";

const product = randomUUID(), claim = randomUUID(), owner = randomUUID(), lease = randomUUID();
const catalog = [{ id: product, sku: "DEMO", name: "Demo jar", form: "jar", materialCategory: "PP" }];
const image = await sharp({ create: { width: 8, height: 8, channels: 3, background: "green" } }).webp().toBuffer();
const hash = createHash("sha256").update(image).digest("hex");
const receipt = { claim_id: claim, status: "AWAITING_CONFIRMATION", candidates: [], source: "VISION_MODEL", model_version: "test", reasons: [] };

test("only exact approved provider hosts and canonical HTTPS base paths are accepted", async () => {
  for (const url of ["https://ai.sumopod.com", "https://ai.sumopod.com/v1/", "https://api.inferhub.dev", "https://api.inferhub.dev/v1/", "https://api.deepseek.com/v1"]) assert.equal(isAllowedRemoteUrl(url), true);
  for (const url of ["https://evil.test", "https://ai.sumopod.com.evil.test", "https://user:pass@ai.sumopod.com", "https://127.0.0.1", "http://ai.sumopod.com", "https://ai.sumopod.com:8443", "https://ai.sumopod.com?secret=x", "https://ai.sumopod.com/#x", "https://ai.sumopod.com/other"]) {
    assert.equal(isAllowedRemoteUrl(url), false, url);
    const provider = createRemoteVisionProvider({ apiKey: "test", baseUrl: url, model: "test", fetchImpl: async () => assert.fail("no credential/image egress") });
    assert.deepEqual((await provider.identify({ image, catalog })).reasons, ["vision_base_url_not_allowed"]);
  }
  const wrongProvider = getVisionProvider({ VISION_PROVIDER: "sumopod", VISION_API_KEY: "test", VISION_MODEL: "test", VISION_SERVICE_URL: "https://api.deepseek.com" });
  assert.deepEqual((await wrongProvider.identify({ image, catalog })).reasons, ["vision_base_url_not_allowed"]);
  const wrongKey = getVisionProvider({ VISION_PROVIDER: "deepseek", VISION_API_KEY: "sumopod-only-key" });
  assert.deepEqual((await wrongKey.identify({ image, catalog })).reasons, ["vision_api_key_missing"]);
  const local = createLocalVisionProvider({ url: "https://evil.test", fetchImpl: async () => assert.fail("no local bypass") });
  assert.deepEqual((await local.identify({ image, catalog })).reasons, ["vision_remote_not_approved"]);
});

test("SumoPod transport disables redirects and sends inline bytes without claim identity", async () => {
  const provider = createRemoteVisionProvider({ apiKey: "test", baseUrl: "https://ai.sumopod.com", model: "test", fetchImpl: async (url, init) => {
    assert.equal(url, "https://ai.sumopod.com/v1/chat/completions");
    assert.equal(init.redirect, "error"); assert.equal(init.cache, "no-store"); assert.equal(init.credentials, "omit");
    assert.ok(init.signal); const body = JSON.parse(init.body);
    assert.match(body.messages[1].content[1].image_url.url, /^data:image\/webp;base64,/);
    assert.equal(init.body.includes(owner), false); assert.equal(init.body.includes(claim), false);
    return Response.json({ choices: [{ message: { content: JSON.stringify({ candidates: [{ product_id: product, confidence: 0.9 }] }) } }] });
  } });
  const result = await provider.identify({ image, catalog });
  assert.equal(result.decision, "SUGGEST"); assert.equal(result.candidates[0].confidence, null);
});

test("unknown, timeout, oversized and malformed provider responses safely require review", async () => {
  for (const fetchImpl of [
    async () => { throw Object.assign(new Error("timeout"), { name: "AbortError" }); },
    async () => new Response("x".repeat(33000)),
    async () => Response.json({ choices: [{ message: { content: "bad json" } }] }),
    async () => Response.json({ choices: [{ message: { content: JSON.stringify({ unknown: true, candidates: [] }) } }] }),
  ]) {
    const provider = createRemoteVisionProvider({ apiKey: "test", baseUrl: "https://ai.sumopod.com", model: "test", fetchImpl });
    assert.equal((await provider.identify({ image, catalog })).decision, "REVIEW");
  }
});

function dbStub({ source = "CAMERA", sha = hash, replay = false } = {}) {
  return {
    rpc: async (name) => { assert.equal(name, "begin_claim_identification"); return { data: replay ? { result: receipt } : { lease_id: lease, version: 1 }, error: null }; },
    from: (table) => table === "claim_images" ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { private_path: "server/path.webp", sha256: sha, capture_source: source }, error: null }) }) }) }
      : { select: () => ({ limit: async () => ({ data: [{ id: product, sku: "DEMO", name: "Demo jar", form: "jar", material_category: "PP" }], error: null }) }) },
    storage: { from: () => ({ download: async () => ({ data: new Blob([image], { type: "image/webp" }), error: null }) }) },
  };
}

test("recognition records only safe catalog IDs after hashing/decoding scoped evidence", async () => {
  let called = 0;
  const provider = { identify: async ({ image: input }) => {
    called++; assert.ok(input.length);
    return { source: "VISION_MODEL", decision: "SUGGEST", modelVersion: "test", candidates: [{ productId: product, score: 0.9, confidence: null }], reasons: ["untrusted provider prose"], latencyMs: 2 };
  } };
  const recorder = { rpc: async (name, args) => {
    assert.equal(name, "record_vision_result"); assert.equal(args.p_consumer_id, owner); assert.equal(args.p_lease_id, lease);
    assert.deepEqual(args.p_result.candidates, [{ product_id: product }]);
    assert.deepEqual(args.p_result.reasons, ["vision_unavailable"]);
    return { data: receipt, error: null };
  } };
  await identifyClaim(dbStub(), recorder, owner, claim, provider);
  assert.equal(called, 1);
});

test("uploaded captures are identified, corrupted hash and processed retries never call the model", async () => {
  let called = 0;
  const provider = { identify: async () => {
    called++;
    return { source: "VISION_MODEL", decision: "SUGGEST", modelVersion: "test", candidates: [{ productId: product, score: 0.9, confidence: null }], reasons: [], latencyMs: 2 };
  } };
  await identifyClaim(dbStub({ source: "MANUAL_REVIEW" }), { rpc: async (_name, args) => {
    assert.equal(args.p_result.source, "VISION_MODEL");
    assert.equal(args.p_result.decision, "SUGGEST");
    return { data: receipt, error: null };
  } }, owner, claim, provider);
  assert.equal(called, 1);

  const noCall = { identify: async () => assert.fail("no inference expected") };
  await identifyClaim(dbStub({ sha: "0".repeat(64) }), { rpc: async (_name, args) => {
    assert.equal(args.p_result.decision, "REVIEW");
    assert.deepEqual(args.p_result.candidates, []);
    return { data: { ...receipt, status: "REVIEW_REQUIRED" }, error: null };
  } }, owner, claim, noCall);
  assert.deepEqual(await identifyClaim(dbStub({ replay: true }), { rpc: async () => assert.fail("no record on replay") }, owner, claim, noCall), receipt);
});

test("manual decisions reject forged actor/status/reward fields and require eligible candidate shape", async () => {
  assert.equal(reviewDecisionSchema.safeParse({ decision: "APPROVE", product_id: product, reason: "catalog checked" }).success, true);
  for (const input of [{ decision: "READY_FOR_DROPOFF", reason: "x" }, { decision: "APPROVE", reason: "x" }, { decision: "REJECT", reason: "" }, { decision: "REJECT", reason: "x", product_id: product }, { decision: "REJECT", reason: "x", reviewed_by: owner }]) assert.equal(reviewDecisionSchema.safeParse(input).success, false);
  await assert.rejects(readClaimJson(new Request("http://test", { method: "POST", body: "x".repeat(4097), headers: { "content-type": "application/json" } })), error => error.code === "PAYLOAD_TOO_LARGE");
});
