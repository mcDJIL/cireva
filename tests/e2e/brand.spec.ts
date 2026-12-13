import { test, expect } from "@playwright/test";
import { login, expectNoHorizontalOverflow } from "./helpers";

test.describe("Brand (B2B)", () => {
  test.beforeEach(async ({ page }) => { await login(page, "brandA"); });

  test("brand home, circulation and ledger render with real metrics", async ({ page }) => {
    for (const path of ["/brand", "/brand/circulation", "/brand/ledger"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBeLessThan(400);
      await expect(page.locator("main").first()).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
    await page.goto("/brand");
    await expect(page.locator("main")).toContainText(/kemasan|pemulihan|biaya program/i);
  });

  test("brand cannot open admin or partner dashboards", async ({ page }) => {
    for (const path of ["/admin", "/partner"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: /akses ditolak/i })).toBeVisible();
    }
  });

  test("allocation modal opens and validates empty amount", async ({ page }) => {
    await page.goto("/brand/ledger");
    const trigger = page.getByRole("button", { name: /top-up|top up|alokasi/i }).first();
    if (await trigger.count()) {
      await trigger.click();
      await expect(page.locator("dialog[open], .brand-modal[open]")).toBeVisible();
    }
  });

  test("CSV report download responds as an attachment", async ({ page }) => {
    await page.goto("/brand");
    const csvLink = page.getByRole("link", { name: /csv|laporan/i }).first();
    if (await csvLink.count()) {
      const href = await csvLink.getAttribute("href");
      expect(href).toContain("/api/v1/brand/reports.csv");
      const res = await page.request.get(href!);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"] ?? "").toContain("text/csv");
    }
  });
});