import assert from "node:assert/strict";
import { test } from "node:test";
import { decideFromScores } from "../../apps/web/lib/vision/decision.ts";
import {
  chatCompletionsUrl,
  createRemoteVisionProvider,
  detectImageMime,
  isAllowedRemoteUrl,
} from "../../apps/web/lib/vision/remote-provider.ts";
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

  const missingKey = getVisionProvider({ VISION_PROVIDER: "deepseek" });
  assert.equal(missingKey.name, "manual-review");
  assert.deepEqual((await missingKey.identify({ image, catalog })).reasons, [
    "vision_api_key_missing",
  ]);

  const deepseek = getVisionProvider({
    VISION_PROVIDER: "deepseek",
    DEEPSEEK_API_KEY: "test-key",
  });
  assert.equal(deepseek.name, "deepseek-flash");

  const gateway = getVisionProvider({
    VISION_PROVIDER: "remote",
    VISION_API_KEY: "test-key",
  });
  assert.equal(gateway.name, "manual-review");

  const gatewayReady = getVisionProvider({
    VISION_PROVIDER: "remote",
    VISION_API_KEY: "test-key",
    VISION_SERVICE_URL: "https://ai.sumopod.com",
    VISION_MODEL: "glm-5.3-flash",
  });
  assert.equal(gatewayReady.name, "glm-5.3-flash");

  const inferhubReady = getVisionProvider({
    VISION_PROVIDER: "remote",
    VISION_API_KEY: "test-key",
    VISION_SERVICE_URL: "https://api.inferhub.dev",
    VISION_MODEL: "glm-5.3-flash",
  });
  assert.equal(inferhubReady.name, "glm-5.3-flash");

  const unapprovedGateway = getVisionProvider({
    VISION_PROVIDER: "remote",
    VISION_API_KEY: "test-key",
    VISION_SERVICE_URL: "https://api.ruvicode.com",
    VISION_MODEL: "glm-5.3-flash",
  });
  assert.deepEqual((await unapprovedGateway.identify({ image: PNG_BYTES, catalog })).reasons, [
    "vision_base_url_not_allowed",
  ]);

  const gatewayNoModel = getVisionProvider({
    VISION_PROVIDER: "remote",
    VISION_API_KEY: "test-key",
    VISION_SERVICE_URL: "https://ai.sumopod.com",
  });
  assert.deepEqual((await gatewayNoModel.identify({ image: PNG_BYTES, catalog })).reasons, [
    "vision_model_missing",
  ]);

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

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

function chatResponse(content) {
  return jsonResponse({ choices: [{ message: { content } }] });
}

function deepseekProvider(fetchImpl, overrides = {}) {
  return createRemoteVisionProvider({
    apiKey: "test-key",
    baseUrl: "https://api.deepseek.com",
    model: "deepseek-flash",
    strictJson: true,
    fetchImpl,
    ...overrides,
  });
}

test("image MIME detection and remote URL allow-list", () => {
  assert.equal(detectImageMime(PNG_BYTES), "image/png");
  assert.equal(detectImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0x00])), "image/jpeg");
  assert.equal(detectImageMime(new Uint8Array([0x47, 0x49, 0x46, 0x38])), "image/gif");
  assert.equal(
    detectImageMime(
      new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]),
    ),
    "image/webp",
  );
  assert.equal(detectImageMime(new Uint8Array([1, 2, 3])), null);

  assert.equal(isAllowedRemoteUrl("https://ai.sumopod.com"), true);
  assert.equal(isAllowedRemoteUrl("https://api.inferhub.dev"), true);
  assert.equal(isAllowedRemoteUrl("https://api.deepseek.com"), true);
  assert.equal(isAllowedRemoteUrl("http://ai.sumopod.com"), false);
  assert.equal(isAllowedRemoteUrl("https://localhost:8443"), false);
  assert.equal(isAllowedRemoteUrl("https://127.0.0.1"), false);
  assert.equal(isAllowedRemoteUrl("not a url"), false);

  assert.equal(chatCompletionsUrl("https://ai.sumopod.com"), "https://ai.sumopod.com/v1/chat/completions");
  assert.equal(chatCompletionsUrl("https://ai.sumopod.com/"), "https://ai.sumopod.com/v1/chat/completions");
  assert.equal(chatCompletionsUrl("https://ai.sumopod.com/v1"), "https://ai.sumopod.com/v1/chat/completions");
  assert.equal(chatCompletionsUrl("https://api.deepseek.com"), "https://api.deepseek.com/v1/chat/completions");
});

test("DeepSeek provider sends a base64 image and a strict catalog prompt", async () => {
  let captured = null;
  const provider = deepseekProvider(async (url, init) => {
    captured = { url, init, body: JSON.parse(init.body) };
    return chatResponse(
      JSON.stringify({
        unknown: false,
        candidates: [{ product_id: PRODUCT_A, confidence: 0.9 }],
      }),
    );
  });

  const result = await provider.identify({ image: PNG_BYTES, catalog });

  assert.equal(captured.url, "https://api.deepseek.com/v1/chat/completions");
  assert.equal(captured.init.headers.authorization, "Bearer test-key");
  assert.equal(captured.body.model, "deepseek-flash");
  assert.deepEqual(captured.body.response_format, { type: "json_object" });
  assert.deepEqual(captured.body.thinking, { type: "disabled" });
  assert.equal(captured.body.messages[0].role, "system");

  const parts = captured.body.messages[1].content;
  assert.equal(parts[0].type, "text");
  assert.ok(parts[0].text.includes(PRODUCT_A));
  assert.equal(parts[1].type, "image_url");
  assert.ok(parts[1].image_url.url.startsWith("data:image/png;base64,"));
  assert.equal(parts[1].image_url.detail, "low");
  assert.equal(JSON.stringify(captured.body).includes("test-key"), false);

  assert.equal(result.source, "VISION_MODEL");
  assert.equal(result.decision, "SUGGEST");
  assert.equal(result.modelVersion, "deepseek-flash");
  assert.equal(result.candidates[0].productId, PRODUCT_A);
  assert.equal(result.candidates[0].confidence, null);
});

test("DeepSeek provider routes unknown and hallucinated ids to review", async () => {
  const unknown = deepseekProvider(async () =>
    chatResponse(JSON.stringify({ unknown: true, reason: "not a skincare package", candidates: [] })),
  );
  const unknownResult = await unknown.identify({ image: PNG_BYTES, catalog });
  assert.equal(unknownResult.decision, "REVIEW");
  assert.deepEqual(unknownResult.reasons, ["vision_unknown_item"]);

  const hallucinated = deepseekProvider(async () =>
    chatResponse(
      JSON.stringify({
        unknown: false,
        candidates: [
          { product_id: "99999999-0000-4000-8000-000000000000", confidence: 0.99 },
          { product_id: PRODUCT_A, confidence: 0.8 },
        ],
      }),
    ),
  );
  const hallucinatedResult = await hallucinated.identify({ image: PNG_BYTES, catalog });
  assert.deepEqual(
    hallucinatedResult.candidates.map((candidate) => candidate.productId),
    [PRODUCT_A],
  );

  const onlyFake = deepseekProvider(async () =>
    chatResponse(
      JSON.stringify({
        unknown: false,
        candidates: [{ product_id: "99999999-0000-4000-8000-000000000000", confidence: 0.99 }],
      }),
    ),
  );
  const fakeResult = await onlyFake.identify({ image: PNG_BYTES, catalog });
  assert.equal(fakeResult.decision, "REVIEW");
  assert.deepEqual(fakeResult.reasons, ["no_candidate"]);
});

test("DeepSeek provider handles malformed output, auth, rate limits and timeouts", async () => {
  const malformed = deepseekProvider(async () => chatResponse("not json at all"));
  assert.deepEqual((await malformed.identify({ image: PNG_BYTES, catalog })).reasons, [
    "vision_invalid_response",
  ]);

  const fenced = deepseekProvider(async () =>
    chatResponse('```json\n{"unknown":false,"candidates":[{"product_id":"' + PRODUCT_A + '","confidence":0.9}]}\n```'),
  );
  assert.equal((await fenced.identify({ image: PNG_BYTES, catalog })).decision, "SUGGEST");

  const unauthorized = deepseekProvider(async () => jsonResponse({ error: "auth" }, 401));
  assert.deepEqual((await unauthorized.identify({ image: PNG_BYTES, catalog })).reasons, [
    "vision_auth_error",
  ]);

  const limited = deepseekProvider(async () => jsonResponse({ error: "rate" }, 429));
  assert.deepEqual((await limited.identify({ image: PNG_BYTES, catalog })).reasons, [
    "vision_rate_limited",
  ]);

  const aborted = deepseekProvider(async () => {
    throw Object.assign(new Error("aborted"), { name: "AbortError" });
  });
  assert.deepEqual((await aborted.identify({ image: PNG_BYTES, catalog })).reasons, [
    "vision_timeout",
  ]);

  const offline = deepseekProvider(async () => {
    throw new Error("ENOTFOUND");
  });
  assert.deepEqual((await offline.identify({ image: PNG_BYTES, catalog })).reasons, [
    "vision_unavailable",
  ]);
});

test("DeepSeek provider rejects unsupported or oversized images without a request", async () => {
  let called = false;
  const provider = deepseekProvider(async () => {
    called = true;
    return chatResponse(JSON.stringify({ unknown: true, candidates: [] }));
  });

  const unsupported = await provider.identify({
    image: new Uint8Array([1, 2, 3, 4]),
    catalog,
  });
  assert.deepEqual(unsupported.reasons, ["vision_unsupported_image"]);

  const oversized = await provider.identify({
    image: new Uint8Array(5 * 1024 * 1024 + 1),
    catalog,
  });
  assert.deepEqual(oversized.reasons, ["vision_image_too_large"]);
  assert.equal(called, false);
});
