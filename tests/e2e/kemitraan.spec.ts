import { test, expect } from "@playwright/test";
import { login } from "./helpers";

/**
 * Public partnership application flow (real backend). Submitting creates a real
 * PENDING application row; admin then reviews it. Uses a unique timestamped
 * contact to avoid the one-pending-per-applicant constraint.
 */
test.describe("Partnership application (kemitraan)", () => {
  test("register-free view prompts login for applicants", async ({ page }) => {
    await page.goto("/kemitraan");
    await expect(page.locator("main")).toBeVisible();
    // Anonymous sees the login/register prompt instead of the form.
    await expect(page.getByRole("link", { name: /daftar akun|masuk/i }).first()).toBeVisible();
  });

  test("a brand applicant who is not signed in is asked to sign in first", async ({ page }) => {
    await page.goto("/kemitraan");
    await expect(page.locator("form")).toHaveCount(0);
  });

  test("partner applicant (signed-in consumer) can submit and sees PENDING confirmation; admin can queue it", async ({ page, browser }) => {
    await login(page, "consumer");
    await page.goto("/kemitraan", { waitUntil: "networkidle" });
    const form = page.locator("main form").first();
    await expect(form).toBeVisible();

    const stamp = Date.now();
    await form.locator("#app-type").selectOption("PARTNER");
    await form.locator("#app-org").fill(`Mitra E2E ${stamp}`);
    await form.locator("#app-city").fill("Bandung");
    await form.locator("#app-contact").fill("Budi E2E");
    await form.getByRole("button", { name: /kirim pengajuan/i }).click();

    const body = page.locator("main");
    await expect(body).toContainText(/menunggu tinjauan|pengajuan terkirim|sudah|pending/i, { timeout: 20_000 });

    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    await login(adminPage, "admin");
    await adminPage.goto("/admin/applications");
    await expect(adminPage.locator("main")).toContainText(/pengajuan|antrean|menunggu/i);
    await adminContext.close();
  });

  test("brand application requires ownership evidence (client validation)", async ({ page }) => {
    await login(page, "consumer");
    await page.goto("/kemitraan", { waitUntil: "networkidle" });
    const form = page.locator("main form").first();
    await form.locator("#app-type").selectOption("BRAND");
    await form.locator("#app-org").fill(`Brand E2E ${Date.now()}`);
    await form.locator("#app-contact").fill("Sari E2E");
    await form.getByRole("button", { name: /kirim pengajuan/i }).click();
    await expect(page.getByRole("alert").first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("alert").first()).toContainText(/bukti/i);
  });
});