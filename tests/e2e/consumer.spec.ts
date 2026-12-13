import { test, expect } from "@playwright/test";
import { login, expectNoHorizontalOverflow, expectNoErrorOverlay } from "./helpers";

test.describe("Consumer (B2C)", () => {
  test.beforeEach(async ({ page }) => { await login(page, "consumer"); });

  test("home, scan, history and profile render for the consumer", async ({ page }) => {
    for (const path of ["/app", "/app/scan", "/app/history", "/app/profile"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBeLessThan(400);
      await expect(page.locator("main").first()).toBeVisible();
      await expectNoErrorOverlay(page);
      await expectNoHorizontalOverflow(page);
    }
  });

  test("wallet shows demo points and no cash-out affordance", async ({ page }) => {
    await page.goto("/app");
    await expect(page.locator("main")).toContainText(/poin/i);
    // Unsupported financial actions must never appear as working controls.
    await expect(page.getByRole("button", { name: /tarik tunai|withdraw|cairkan/i })).toHaveCount(0);
  });

  test("history filters by status via URL and returns a list or empty state", async ({ page }) => {
    await page.goto("/app/history");
    await expect(page.locator("main")).toBeVisible();
    const collectedFilter = page.getByRole("link", { name: /diterima/i }).first();
    if (await collectedFilter.count()) {
      await collectedFilter.click();
      await page.waitForURL(/status=COLLECTED/);
      await expect(page.locator("main")).toBeVisible();
    }
  });

  test("rewards page lists demo catalog without real payment methods", async ({ page }) => {
    await page.goto("/app/rewards");
    await expect(page.locator("main")).toBeVisible();
    // No real e-wallet/bank transfer integration is offered as a working action.
    await expect(page.locator("main")).not.toContainText(/gopay|shopeepay|dana wallet|transfer bca|nomor rekening/i);
  });

  test("scan workbench offers manual upload fallback when camera unavailable", async ({ page }) => {
    await page.goto("/app/scan");
    // Camera is denied by default in headless; a fallback control must be reachable.
    await expect(page.locator("main")).toContainText(/unggah|upload|kamera|foto|pindai/i);
  });

  test("profile rejects cross-role protected routes", async ({ page }) => {
    for (const path of ["/admin", "/partner", "/brand"]) {
      await page.goto(path);
      // Consumer must not see other dashboards; access denied is rendered in place.
      await expect(page.getByRole("heading", { name: /akses ditolak/i })).toBeVisible();
    }
  });
});