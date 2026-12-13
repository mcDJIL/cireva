import { test, expect } from "@playwright/test";
import { login, ACCOUNTS } from "./helpers";

/**
 * Cross-role authorization matrix. Protected layouts render <AccessDenied>
 * ("Akses ditolak") in place for the wrong role and the real dashboard for the
 * permitted role. One login per role keeps the suite fast.
 */
const PROTECTED: Record<string, Array<keyof typeof ACCOUNTS>> = {
  "/app": ["consumer"],
  "/partner": ["partner", "processor"],
  "/brand": ["brandA", "brandB"],
  "/admin": ["admin"],
};

for (const role of Object.keys(ACCOUNTS) as Array<keyof typeof ACCOUNTS>) {
  test(`${role}: only permitted dashboards open, others show access denied`, async ({ page }) => {
    await login(page, role);
    for (const [prefix, allowed] of Object.entries(PROTECTED)) {
      await page.goto(prefix);
      const denied = page.getByRole("heading", { name: /akses ditolak/i });
      if (allowed.includes(role)) {
        await expect(denied, `${role} should access ${prefix}`).toHaveCount(0);
        await expect(page.locator("main").first()).toBeVisible();
      } else {
        await expect(denied, `${role} should be denied ${prefix}`).toBeVisible();
      }
    }
  });
}

test("API returns 401 for anonymous and 403 for cross-role", async ({ page }) => {
  const anon = await page.request.get("/api/v1/brand/metrics?from=2026-12-01&to=2026-12-13");
  expect(anon.status()).toBe(401);
  await login(page, "consumer");
  const forbidden = await page.request.get("/api/v1/brand/metrics?from=2026-12-01&to=2026-12-13");
  expect(forbidden.status()).toBe(403);
});