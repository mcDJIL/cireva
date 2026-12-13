import { test, expect } from "@playwright/test";
import { login, expectNoHorizontalOverflow, expectNoErrorOverlay } from "./helpers";

test.describe("Admin (internal operations)", () => {
  test.beforeEach(async ({ page }) => { await login(page, "admin"); });

  test("all seven admin pages render", async ({ page }) => {
    for (const path of ["/admin", "/admin/reviews", "/admin/applications", "/admin/claims", "/admin/users", "/admin/organizations", "/admin/audit", "/admin/profile"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBeLessThan(400);
      await expect(page.locator("main").first()).toBeVisible();
      await expectNoErrorOverlay(page);
      await expectNoHorizontalOverflow(page);
    }
  });

  test("admin read APIs are reachable with the session and return data envelopes", async ({ page }) => {
    for (const path of ["/api/v1/admin/claims", "/api/v1/admin/users", "/api/v1/admin/organizations", "/api/v1/admin/audit", "/api/v1/admin/applications"]) {
      const res = await page.request.get(path);
      expect(res.status(), path).toBe(200);
      const body = await res.json();
      expect(body).toHaveProperty("data");
      expect(body.error).toBeNull();
    }
  });

  test("admin mutation without idempotency key is rejected", async ({ page }) => {
    const res = await page.request.post("/api/v1/admin/organizations/00000000-0000-4000-8000-0000000000a1/status", {
      headers: { "content-type": "application/json", origin: new URL(page.url()).origin },
      data: { active: false },
    });
    expect(res.status()).toBe(400);
  });

  test("applications review page shows queue or empty state", async ({ page }) => {
    await page.goto("/admin/applications");
    await expect(page.locator("main")).toContainText(/pengajuan|antrean|menunggu|belum ada/i);
  });

  test("admin cannot be redirected out of its own console", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin(\/|$)/);
  });
});