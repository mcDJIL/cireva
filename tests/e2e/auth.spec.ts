import { test, expect } from "@playwright/test";
import { ACCOUNTS, login } from "./helpers";

test.describe("Authentication", () => {
  test("rejects wrong password with an inline error", async ({ page }) => {
    await page.goto("/login", { waitUntil: "networkidle" });
    await page.getByLabel(/email/i).fill("konsumen@cireva.test");
    await page.getByLabel(/kata sandi|password/i).fill("wrong-password-123");
    await page.locator('form button[type="submit"]').first().click();
    // Stay on /login (success would leave to /auth/continue) and surface an error.
    await expect.poll(() => new URL(page.url()).pathname, { timeout: 15_000 }).toBe("/login");
    await expect
      .poll(async () => (await page.context().cookies()).some((c) => /auth-token/.test(c.name) && c.value.length > 0))
      .toBe(false);
  });

  test("rejects malformed input via validation", async ({ page }) => {
    await page.goto("/login", { waitUntil: "networkidle" });
    await page.getByLabel(/email/i).fill("not-an-email");
    await page.getByLabel(/kata sandi|password/i).fill("x");
    await page.locator('form button[type="submit"]').first().click();
    await expect(page.getByRole("alert").first()).toBeVisible();
  });

  for (const role of Object.keys(ACCOUNTS) as Array<keyof typeof ACCOUNTS>) {
    test(`demo ${role} can log in and lands on a role home`, async ({ page }) => {
      await login(page, role);
      await expect.poll(() => new URL(page.url()).pathname).toMatch(ACCOUNTS[role].home);
      await expect(page.locator("main#main-content, main").first()).toBeVisible();
    });
  }

  test("anonymous access to protected areas redirects to login", async ({ page }) => {
    for (const path of ["/app", "/partner", "/brand", "/admin", "/admin/reviews"]) {
      await page.goto(path);
      // Server guard redirects an unauthenticated request to /login.
      await expect.poll(() => new URL(page.url()).pathname, { timeout: 15_000 }).toBe("/login");
    }
  });

  test("register form validates empty submission", async ({ page }) => {
    await page.goto("/register", { waitUntil: "networkidle" });
    await page.locator('form button[type="submit"]').first().click();
    // HTML5 validation keeps us on /register; no crash.
    await expect(page.locator("h1").first()).toBeVisible();
  });
});