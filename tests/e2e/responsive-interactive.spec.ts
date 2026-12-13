import { test, expect } from "@playwright/test";
import { login } from "./helpers";

const NARROW = [300, 320, 375, 480, 768];

async function noOverflow(page: import("@playwright/test").Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow, "no horizontal overflow").toBe(false);
}

async function dialogWithinViewport(page: import("@playwright/test").Page) {
  const rect = await page.evaluate(() => {
    const d = document.querySelector("dialog[open]") as HTMLElement | null;
    if (!d) return null;
    const r = d.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: window.innerWidth, h: window.innerHeight };
  });
  expect(rect, "dialog open").not.toBeNull();
  expect(rect!.left).toBeGreaterThanOrEqual(-1);
  expect(rect!.right).toBeLessThanOrEqual(rect!.w + 1);
  expect(rect!.top).toBeGreaterThanOrEqual(-1);
  expect(rect!.bottom).toBeLessThanOrEqual(rect!.h + 1);
}

test.describe("Interactive responsive surfaces", () => {
  for (const width of NARROW) {
    test(`public mobile drawer @ ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/", { waitUntil: "networkidle" });
      const trigger = page.getByRole("button", { name: /buka navigasi/i });
      if (await trigger.isVisible()) {
        await trigger.click();
        await expect(page.locator("dialog[open]")).toBeVisible();
        await dialogWithinViewport(page);
        await noOverflow(page);
      }
    });
  }

  for (const width of NARROW) {
    test(`brand top-up dialog @ ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await login(page, "brandA");
      await page.goto("/brand/ledger", { waitUntil: "networkidle" });
      const trigger = page.getByRole("button", { name: /top-up|top up/i }).first();
      if (await trigger.count()) {
        await trigger.click();
        await expect(page.locator("dialog[open]")).toBeVisible();
        await dialogWithinViewport(page);
        await noOverflow(page);
      }
    });
  }

  for (const width of NARROW) {
    test(`partner processing dialog @ ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await login(page, "partner");
      await page.goto("/partner/processing", { waitUntil: "networkidle" });
      const trigger = page.getByRole("button", { name: /terima batch|catat hasil|lihat hasil/i }).first();
      if (await trigger.count()) {
        await trigger.click();
        await expect(page.locator("dialog[open]")).toBeVisible();
        await dialogWithinViewport(page);
        await noOverflow(page);
      }
    });
  }

  test("admin applications review expands without overflow @ 320px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await login(page, "admin");
    await page.goto("/admin/applications", { waitUntil: "networkidle" });
    const review = page.getByRole("button", { name: /^tinjau$/i }).first();
    if (await review.count()) {
      await review.click();
      await noOverflow(page);
    }
  });
});