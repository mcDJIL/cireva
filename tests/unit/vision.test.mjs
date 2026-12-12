import assert from "node:assert/strict";
import { test } from "node:test";
import { decideFromScores } from "../../apps/web/lib/vision/decision.ts";
import { getVisionProvider, isLoopbackUrl } from "../../apps/web/lib/vision/index.ts";
import {
  createLocalVisionProvider,
  MAX_IMAGE_BYTES,
} from "../../apps/web/lib/vision/local-provider.ts";
import { createManualVisionProvider } from "../../apps/web/lib/vision/manual-provider.ts";

const PRODUCT_A = "40000000-0000-4000-8000-000000000001";
const PRODUCT_B = "40000000-0000-4000-8000-000000000002";
const PRODUCT_C = "40000000-0000-4000-8000-000000000003";
const PRODUCT_D = "40000000-0000-4000-8000-000000000004";

const catalog = [
  {
    id: PRODUCT_A,
    sku: "BR-A-SRM30",
    name: "Serum Bening 30 ml",
    form: "botol tetes",
    materialCategory: "GLASS",
  },
];

const image = new Uint8Array([1, 2, 3, 4]);

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("a confident, clearly separated score becomes a suggestion", () => {
  const result = decideFromScores(
    [
      { productId: PRODUCT_A, score: 0.82 },
      { productId: PRODUCT_B, score: 0.11 },
    ],
    { modelVersion: "test-model", latencyMs: 42 },
  );

  assert.equal(result.source, "VISION_MODEL");
  assert.equal(result.decision, "SUGGEST");
  assert.equal(result.candidates.length, 2);
  assert.equal(result.candidates[0].productId, PRODUCT_A);
  assert.equal(result.candidates[0].confidence, null);
  assert.deepEqual(result.reasons, []);
  assert.equal(result.latencyMs, 42);
});

test("low scores and close scores go to review instead of auto-suggest", () => {
  const low = decideFromScores(
    [
      { productId: PRODUCT_A, score: 0.31 },
      { productId: PRODUCT_B, score: 0.2 },
    ],
    { modelVersion: "test-model", latencyMs: 10 },
  );
  assert.equal(low.decision, "REVIEW");
  assert.deepEqual(low.reasons, ["low_confidence"]);

  const ambiguous = decideFromScores(
    [
      { productId: PRODUCT_A, score: 0.62 },
      { productId: PRODUCT_B, score: 0.58 },
    ],
    { modelVersion: "test-model", latencyMs: 10 },
  );
  assert.equal(ambiguous.decision, "REVIEW");
  assert.deepEqual(ambiguous.reasons, ["ambiguous_candidate"]);
});

test("missing or invalid scores produce an honest manual review", () => {
  const empty = decideFromScores([], { modelVersion: "test-model", latencyMs: 5 });
  assert.equal(empty.source, "MANUAL_REVIEW");
  assert.equal(empty.decision, "REVIEW");
  assert.deepEqual(empty.reasons, ["no_candidate"]);

  const invalid = decideFromScores(
    [
      { productId: PRODUCT_A, score: Number.NaN },
      { productId: PRODUCT_B, score: 1.4 },
      { productId: PRODUCT_C, score: -0.2 },
    ],
    { modelVersion: "test-model", latencyMs: 5 },
  );
  assert.equal(invalid.decision, "REVIEW");
  assert.deepEqual(invalid.reasons, ["no_candidate"]);
  assert.equal(invalid.candidates.length, 0);
});

test("candidates are deduped, ranked and capped at three", () => {
  const result = decideFromScores(
    [
      { productId: PRODUCT_A, score: 0.9 },
      { productId: PRODUCT_A, score: 0.2 },
      { productId: PRODUCT_B, score: 0.5 },
      { productId: PRODUCT_C, score: 0.4 },
      { productId: PRODUCT_D, score: 0.3 },
    ],
    { modelVersion: "test-model", latencyMs: 7 },
  );

  assert.deepEqual(
    result.candidates.map((candidate) => candidate.productId),
    [PRODUCT_A, PRODUCT_B, PRODUCT_C],
  );
  assert.equal(result.candidates[0].score, 0.9);
});

test("manual provider returns review with the given reason", async () => {
  const provider = createManualVisionProvider("vision_provider_not_configured");
  const result = await provider.identify({ image, catalog });

  assert.equal(provider.name, "manual-review");
  assert.equal(result.source, "MANUAL_REVIEW");
  assert.equal(result.decision, "REVIEW");
  assert.equal(result.modelVersion, null);
  assert.deepEqual(result.reasons, ["vision_provider_not_configured"]);
});

test("provider selection only allows loopback and otherwise falls back to review", async () => {
  const unconfigured = getVisionProvider({});
  assert.equal(unconfigured.name, "manual-review");
  assert.deepEqual((await unconfigured.identify({ image, catalog })).reasons, [
    "vision_provider_not_configured",
  ]);

  const missingUrl = getVisionProvider({ VISION_PROVIDER: "local" });
  assert.equal(missingUrl.name, "manual-review");
  assert.deepEqual((await missingUrl.identify({ image, catalog })).reasons, [
    "vision_service_url_missing",
  ]);

  const remote = getVisionProvider({
    VISION_PROVIDER: "local",
    VISION_SERVICE_URL: "http://vision.example.com:8787",
  });
  assert.equal(remote.name, "manual-review");
  assert.deepEqual((await remote.identify({ image, catalog })).reasons, [
    "vision_remote_not_approved",
  ]);

  const local = getVisionProvider({
    VISION_PROVIDER: "local",
    VISION_SERVICE_URL: "http://127.0.0.1:8787",
  });
  assert.equal(local.name, "local-clip");

  assert.equal(isLoopbackUrl("http://127.0.0.1:8787"), true);
  assert.equal(isLoopbackUrl("http://localhost:8787"), true);
  assert.equal(isLoopbackUrl("http://[::1]:8787"), true);
  assert.equal(isLoopbackUrl("https://vision.example.com"), false);
  assert.equal(isLoopbackUrl("ftp://127.0.0.1"), false);
  assert.equal(isLoopbackUrl("not a url"), false);
});

test("local provider maps service scores and sends the catalog", async () => {
  let capturedBody = null;
  const provider = createLocalVisionProvider({
    url: "http://127.0.0.1:8787/",
    timeoutMs: 2000,
    fetchImpl: async (url, init) => {
      assert.equal(url, "http://127.0.0.1:8787/identify");
      capturedBody = JSON.parse(init.body);
      return jsonResponse({
        modelVersion: "Xenova/clip-vit-base-patch32@q8",
        latencyMs: 1200,
        scores: [{ id: PRODUCT_A, score: 0.77 }],
      });
    },
  });

  const result = await provider.identify({ image, catalog });

  assert.equal(result.decision, "SUGGEST");
  assert.equal(result.candidates[0].productId, PRODUCT_A);
  assert.equal(capturedBody.catalog.length, 1);
  assert.equal(capturedBody.catalog[0].id, PRODUCT_A);
  assert.equal(capturedBody.imageBase64, Buffer.from(image).toString("base64"));
});

test("local provider degrades to review on bad responses and failures", async () => {
  const invalid = createLocalVisionProvider({
    url: "http://127.0.0.1:8787",
    fetchImpl: async () => jsonResponse({ modelVersion: "m", scores: "nope" }),
  });
  assert.deepEqual((await invalid.identify({ image, catalog })).reasons, [
    "vision_invalid_response",
  ]);

  const httpError = createLocalVisionProvider({
    url: "http://127.0.0.1:8787",
    fetchImpl: async () => jsonResponse({ error: "VISION_UNAVAILABLE" }, 503),
  });
  assert.deepEqual((await httpError.identify({ image, catalog })).reasons, [
    "vision_http_error",
  ]);

  const aborted = createLocalVisionProvider({
    url: "http://127.0.0.1:8787",
    fetchImpl: async () => {
      throw Object.assign(new Error("aborted"), { name: "AbortError" });
    },
  });
  assert.deepEqual((await aborted.identify({ image, catalog })).reasons, ["vision_timeout"]);

  const offline = createLocalVisionProvider({
    url: "http://127.0.0.1:8787",
    fetchImpl: async () => {
      throw new Error("ECONNREFUSED");
    },
  });
  assert.deepEqual((await offline.identify({ image, catalog })).reasons, ["vision_unavailable"]);
});

test("local provider rejects oversized or missing input without calling the service", async () => {
  let called = false;
  const provider = createLocalVisionProvider({
    url: "http://127.0.0.1:8787",
    fetchImpl: async () => {
      called = true;
      return jsonResponse({ modelVersion: "m", latencyMs: 1, scores: [] });
    },
  });

  const oversized = await provider.identify({
    image: new Uint8Array(MAX_IMAGE_BYTES + 1),
    catalog,
  });
  assert.deepEqual(oversized.reasons, ["vision_image_too_large"]);

  const empty = await provider.identify({ image: new Uint8Array(), catalog });
  assert.deepEqual(empty.reasons, ["vision_image_missing"]);

  const noCatalog = await provider.identify({ image, catalog: [] });
  assert.deepEqual(noCatalog.reasons, ["vision_catalog_empty"]);

  assert.equal(called, false);
});
