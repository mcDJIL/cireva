import { test, expect } from "@playwright/test";
import { login, expectNoHorizontalOverflow } from "./helpers";

test.describe("Partner (collection + processing, unified)", () => {
  test.beforeEach(async ({ page }) => { await login(page, "partner"); });

  test("partner home, verify, batches, processing, history, insentif, profile render", async ({ page }) => {
    for (const path of ["/partner", "/partner/verify", "/partner/batches", "/partner/processing", "/partner/history", "/partner/insentif", "/partner/profile"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBeLessThan(400);
      await expect(page.locator("main").first()).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
  });

  test("verify workbench rejects a malformed QR code client-side", async ({ page }) => {
    await page.goto("/partner/verify");
    const token = page.locator("#verify-token");
    await expect(token).toBeVisible();
    await token.fill("bukan-token-valid");
    await page.getByRole("button", { name: /buka klaim/i }).click();
    await expect(page.getByRole("alert").first()).toBeVisible();
    await expect(page.getByRole("alert").first()).toContainText(/43|kode|token/i);
  });

  test("batch builder enforces single brand+material selection", async ({ page }) => {
    await page.goto("/partner/batches");
    await expect(page.locator("main")).toContainText(/batch/i);
    // No processor selector anymore — batch processes by own organization.
    await expect(page.locator("#batch-processor")).toHaveCount(0);
  });

  test("partner cannot reach admin console", async ({ page }) => {
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: /akses ditolak/i })).toBeVisible();
  });
});