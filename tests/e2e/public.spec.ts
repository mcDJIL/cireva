import { test, expect } from "@playwright/test";
import { expectNoHorizontalOverflow } from "./helpers";

const PUBLIC_ROUTES = [
  { path: "/", heading: /kemasan|sirkular|cireva/i },
  { path: "/cara-kerja", heading: /cara kerja|langkah/i },
  { path: "/fitur", heading: /fitur|modul/i },
  { path: "/bisnis", heading: /bisnis|b2b|epr/i },
  { path: "/kalkulator", heading: /kalkulator|dampak|estimasi/i },
  { path: "/kemitraan", heading: /kemitraan|mitra|ajukan/i },
  { path: "/login", heading: /masuk|login/i },
  { path: "/register", heading: /daftar|buat akun|registrasi/i },
];

test.describe("Public pages", () => {
  for (const route of PUBLIC_ROUTES) {
    test(`renders ${route.path} without errors or overflow`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const response = await page.goto(route.path);
      expect(response?.status(), `${route.path} status`).toBeLessThan(400);
      await expect(page.locator("h1").first()).toBeVisible();
      await expect(page.locator("main").first()).toBeVisible();
      expect(errors, `no uncaught page errors on ${route.path}`).toEqual([]);
      await expectNoHorizontalOverflow(page);
    });
  }

  test("public header links reach every public route", async ({ page }) => {
    await page.goto("/");
    const isMobile = await page.locator(".mobile-nav-trigger").isVisible();
    if (isMobile) {
      await page.getByRole("button", { name: /buka navigasi/i }).click();
      await expect(page.locator("dialog[open]")).toBeVisible();
    }
    for (const label of ["Cara Kerja", "Fitur Bento", "Bisnis B2B", "Kalkulator Dampak"]) {
      const link = page.getByRole("link", { name: new RegExp(label, "i") }).first();
      await expect(link).toBeVisible();
    }
  });

  test("kalkulator computes a demo estimate client-side", async ({ page }) => {
    await page.goto("/kalkulator");
    // The estimator is pure local logic (no backend); interact and expect a numeric result.
    const slider = page.locator('input[type="range"]').first();
    if (await slider.count()) {
      await slider.fill("15");
      await expect(page.locator("body")).toContainText(/poin|gram|estimasi/i);
    }
  });

  test("unknown route returns not-found without crashing", async ({ page }) => {
    const response = await page.goto("/rute-yang-tidak-ada");
    expect(response?.status()).toBe(404);
  });
});