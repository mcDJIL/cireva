import { test, expect, type Page, type APIRequestContext } from "@playwright/test";
import { login } from "./helpers";

/**
 * T19.2 HTTP API-contract checks. Reuses the E2E login helper (real session
 * cookies) and exercises the request/response contract at the HTTP boundary:
 * auth guards, role authorization, input validation, Origin enforcement,
 * mandatory Idempotency-Key, and the standard error envelope with no-store +
 * request id. Business/transaction semantics live in the DB integration suite.
 */

const ORIGIN = process.env.E2E_BASE_URL ?? "http://localhost:3101";

function expectEnvelope(body: unknown) {
  const b = body as { data: unknown; error: { code: string; message: string; requestId: string } | null };
  expect(b).toHaveProperty("data");
  expect(b).toHaveProperty("error");
  return b;
}

async function getJson(ctx: APIRequestContext, path: string) {
  const res = await ctx.get(path, { headers: { origin: ORIGIN } });
  return { res, body: expectEnvelope(await res.json()) };
}

test.describe("API contract: anonymous", () => {
  test("protected reads return 401 with no-store + request id", async ({ request }) => {
    const cases = [
      "/api/v1/brand/metrics?from=2026-12-01&to=2026-12-13",
      "/api/v1/admin/claims",
      "/api/v1/admin/users",
      "/api/v1/admin/audit",
      "/api/v1/reviews",
      "/api/v1/wallet",
      "/api/v1/rewards",
    ];
    for (const path of cases) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(401);
      expect(res.headers()["cache-control"] ?? "").toContain("no-store");
      expect(res.headers()["x-request-id"]).toBeTruthy();
      const body = expectEnvelope(await res.json());
      expect(body.error?.code).toBe("AUTH_REQUIRED");
      expect(body.data).toBeNull();
    }
  });

  test("mutations reject anonymous before touching data", async ({ request }) => {
    const res = await request.post("/api/v1/claims", { headers: { origin: ORIGIN } });
    expect(res.status()).toBe(401);
  });
});

test.describe("API contract: consumer", () => {
  test.beforeEach(async ({ page }) => { await login(page, "consumer"); });

  test("own-scope reads succeed; cross-role reads are 403", async ({ page }) => {
    const wallet = await getJson(page.request, "/api/v1/wallet");
    expect(wallet.res.status()).toBe(200);
    expect(wallet.body.error).toBeNull();

    for (const path of ["/api/v1/brand/metrics?from=2026-12-01&to=2026-12-13", "/api/v1/admin/claims", "/api/v1/admin/users"]) {
      const res = await page.request.get(path);
      expect(res.status(), path).toBe(403);
      expect((await res.json()).error.code).toBe("FORBIDDEN");
    }
  });

  test("claim list validates query params and rejects unknown keys", async ({ page }) => {
    const bad = await page.request.get("/api/v1/claims?status=NOT_A_STATUS");
    expect(bad.status()).toBe(400);
    const dup = await page.request.get("/api/v1/claims?limit=5&limit=6");
    expect(dup.status()).toBe(400);
    const ok = await getJson(page.request, "/api/v1/claims?limit=5");
    expect(ok.res.status()).toBe(200);
    expect(Array.isArray((ok.body.data as { items: unknown[] }).items)).toBe(true);
  });

  test("confirm rejects missing/invalid body and query params", async ({ page }) => {
    const id = "00000000-0000-4000-8000-000000000000";
    // No JSON body.
    const empty = await page.request.post(`/api/v1/claims/${id}/confirm`, { headers: { origin: ORIGIN, "content-type": "application/json" } });
    expect([400]).toContain(empty.status());
    // Wrong content type.
    const badType = await page.request.post(`/api/v1/claims/${id}/confirm`, { headers: { origin: ORIGIN, "content-type": "text/plain" }, data: "{}" });
    expect([415, 400]).toContain(badType.status());
    // Query params are forbidden.
    const query = await page.request.post(`/api/v1/claims/${id}/confirm?x=1`, { headers: { origin: ORIGIN, "content-type": "application/json" }, data: JSON.stringify({ candidate_id: id }) });
    expect(query.status()).toBe(400);
    // Missing Origin → forbidden.
    const noOrigin = await page.request.post(`/api/v1/claims/${id}/confirm`, { headers: { "content-type": "application/json" }, data: JSON.stringify({ candidate_id: id }) });
    expect(noOrigin.status()).toBe(403);
  });
});

test.describe("API contract: partner", () => {
  test.beforeEach(async ({ page }) => { await login(page, "partner"); });

  test("accept requires a valid Idempotency-Key and strict body", async ({ page }) => {
    const id = "00000000-0000-4000-8000-000000000000";
    // Canonical 32-byte base64url token so shape validation passes.
    const token = Buffer.from(require("node:crypto").randomBytes(32)).toString("base64url");
    const body = JSON.stringify({ token, measured_weight_g: 42, material_confirmed: "PET", physical_checked: true });
    // Missing idempotency key.
    const noKey = await page.request.post(`/api/v1/partner/claims/${id}/accept`, {
      headers: { origin: ORIGIN, "content-type": "application/json" }, data: body,
    });
    expect(noKey.status()).toBe(400);
    // Invalid key format.
    const badKey = await page.request.post(`/api/v1/partner/claims/${id}/accept`, {
      headers: { origin: ORIGIN, "content-type": "application/json", "Idempotency-Key": "short" }, data: body,
    });
    expect(badKey.status()).toBe(400);
    // Unknown claim → 404 with a valid key + body.
    const notFound = await page.request.post(`/api/v1/partner/claims/${id}/accept`, {
      headers: { origin: ORIGIN, "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() }, data: body,
    });
    expect(notFound.status()).toBe(404);
    expect((await notFound.json()).error.code).toBe("NOT_FOUND");
  });

  test("lookup validates token shape", async ({ page }) => {
    const res = await page.request.post("/api/v1/partner/lookup", {
      headers: { origin: ORIGIN, "content-type": "application/json" },
      data: JSON.stringify({ token: "not-a-valid-token" }),
    });
    expect(res.status()).toBe(400);
  });

  test("partner cannot read admin or brand APIs", async ({ page }) => {
    for (const path of ["/api/v1/admin/claims", "/api/v1/brand/metrics?from=2026-12-01&to=2026-12-13"]) {
      const res = await page.request.get(path);
      expect(res.status(), path).toBe(403);
    }
  });
});

test.describe("API contract: admin", () => {
  test.beforeEach(async ({ page }) => { await login(page, "admin"); });

  test("admin reads succeed and return envelopes", async ({ page }) => {
    for (const path of ["/api/v1/admin/claims", "/api/v1/admin/users", "/api/v1/admin/organizations", "/api/v1/admin/audit", "/api/v1/admin/applications"]) {
      const { res, body } = await getJson(page.request, path);
      expect(res.status(), path).toBe(200);
      expect(body.error).toBeNull();
    }
  });

  test("org-status mutation enforces Origin + Idempotency-Key", async ({ page }) => {
    const orgId = "00000000-0000-4000-8000-0000000000a1";
    const noOrigin = await page.request.post(`/api/v1/admin/organizations/${orgId}/status`, {
      headers: { "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      data: JSON.stringify({ active: false }),
    });
    expect(noOrigin.status()).toBe(403);
    const noKey = await page.request.post(`/api/v1/admin/organizations/${orgId}/status`, {
      headers: { origin: ORIGIN, "content-type": "application/json" },
      data: JSON.stringify({ active: false }),
    });
    expect(noKey.status()).toBe(400);
  });

  test("review decision validates the discriminated body", async ({ page }) => {
    const id = "00000000-0000-4000-8000-000000000000";
    const missingReason = await page.request.post(`/api/v1/reviews/${id}/decision`, {
      headers: { origin: ORIGIN, "content-type": "application/json" },
      data: JSON.stringify({ decision: "APPROVE", product_id: "00000000-0000-4000-8000-000000000001" }),
    });
    expect(missingReason.status()).toBe(400);
    const badDecision = await page.request.post(`/api/v1/reviews/${id}/decision`, {
      headers: { origin: ORIGIN, "content-type": "application/json" },
      data: JSON.stringify({ decision: "DROP_TABLE", reason: "x" }),
    });
    expect(badDecision.status()).toBe(400);
  });

  test("brand CSV report requires brand scope (admin is not brand)", async ({ page }) => {
    const res = await page.request.get("/api/v1/brand/reports.csv?from=2026-12-01&to=2026-12-13");
    expect([403]).toContain(res.status());
  });
});

test.describe("API contract: brand", () => {
  test.beforeEach(async ({ page }) => { await login(page, "brandA"); });

  test("brand reads scoped metrics/ledger/batches; rejects admin", async ({ page }) => {
    for (const path of [
      "/api/v1/brand/metrics?from=2026-12-01&to=2026-12-13",
      "/api/v1/brand/ledger?from=2026-12-01&to=2026-12-13",
      "/api/v1/brand/batches?from=2026-12-01&to=2026-12-13",
    ]) {
      const res = await page.request.get(path);
      expect(res.status(), path).toBe(200);
    }
    const admin = await page.request.get("/api/v1/admin/claims");
    expect(admin.status()).toBe(403);
  });

  test("brand metrics validates the period window", async ({ page }) => {
    const inverted = await page.request.get("/api/v1/brand/metrics?from=2026-12-13&to=2026-12-01");
    expect(inverted.status()).toBe(400);
    const tooLong = await page.request.get("/api/v1/brand/metrics?from=2024-01-01&to=2026-12-01");
    expect(tooLong.status()).toBe(400);
  });
});
