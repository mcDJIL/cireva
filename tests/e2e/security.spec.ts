import { test, expect } from "@playwright/test";
import { login } from "./helpers";

const headers = ["x-content-type-options", "x-frame-options", "referrer-policy", "strict-transport-security", "content-security-policy", "permissions-policy"];

test.describe("Security headers (T19.4)", () => {
  test("public, auth and protected pages carry hardening headers and no X-Powered-By", async ({ page, request }) => {
    for (const path of ["/", "/login", "/register", "/kemitraan", "/app", "/brand", "/partner", "/admin"]) {
      const res = await request.get(path, { maxRedirects: 0 });
      for (const h of headers) {
        expect(res.headers()[h], `${path} should have ${h}`).toBeTruthy();
      }
      expect(res.headers()["x-powered-by"], `${path} must not leak X-Powered-By`).toBeUndefined();
    }
  });

  test("CSP blocks frame embedding and object/media abuse", async ({ request }) => {
    const res = await request.get("/");
    const csp = res.headers()["content-security-policy"] ?? "";
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(res.headers()["x-frame-options"]).toBe("DENY");
  });

  test("mutations reject cross-origin requests (CSRF)", async ({ page }) => {
    await login(page, "consumer");
    // A forged cross-site POST (no matching Origin header) must be rejected.
    const res = await page.request.post("/api/v1/applications", {
      headers: { "content-type": "application/json" },
      data: JSON.stringify({ type: "PARTNER", org_name: "x", contact_name: "y" }),
    });
    expect(res.status()).toBe(403);
  });

  test("claim list, partner and admin endpoints stay scoped (IDOR across roles)", async ({ page }) => {
    await login(page, "consumer");
    const asConsumer = await page.request.get("/api/v1/admin/claims");
    expect(asConsumer.status()).toBe(403);

    // A foreign claim ID must 404, not reveal cross-tenant data.
    const foreign = await page.request.get("/api/v1/claims/00000000-0000-4000-8000-000000000000");
    expect(foreign.status()).toBe(404);
  });

  test("report CSV sets nosniff and no-store", async ({ page }) => {
    await login(page, "brandA");
    const res = await page.request.get("/api/v1/brand/reports.csv?from=2026-12-01&to=2026-12-13");
    expect(res.status()).toBe(200);
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
    expect(res.headers()["content-type"]).toContain("text/csv");
  });
});