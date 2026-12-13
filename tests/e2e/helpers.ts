import { expect, type Page } from "@playwright/test";

export const DEMO_PASSWORD = process.env.SEED_PASSWORD ?? "";

export const ACCOUNTS = {
  consumer: { email: "konsumen@cireva.test", home: /^\/app(\/|$)/ },
  brandA: { email: "brand.a@cireva.test", home: /^\/brand(\/|$)/ },
  brandB: { email: "brand.b@cireva.test", home: /^\/brand(\/|$)/ },
  partner: { email: "partner.a@cireva.test", home: /^\/partner(\/|$)/ },
  processor: { email: "processor.a@cireva.test", home: /^\/partner(\/|$)/ },
  admin: { email: "admin@cireva.test", home: /^\/admin(\/|$)/ },
} as const;

export type DemoRole = keyof typeof ACCOUNTS;

export const ROLE_HOME: Record<DemoRole, string> = {
  consumer: "/app",
  brandA: "/brand",
  brandB: "/brand",
  partner: "/partner",
  processor: "/partner",
  admin: "/admin",
};

/** Log in through the real /login form, then land deterministically on the role home. */
export async function login(page: Page, role: DemoRole) {
  const account = ACCOUNTS[role];
  const hasSession = async () =>
    (await page.context().cookies()).some((c) => /auth-token/.test(c.name) && c.value.length > 0);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    await page.goto("/login", { waitUntil: "networkidle" });
    await page.waitForFunction(() => {
      const btn = document.querySelector('form button[type="submit"]') as HTMLButtonElement | null;
      return !!btn && !btn.disabled;
    }, { timeout: 20_000 });
    await page.getByLabel(/email/i).fill(account.email);
    await page.getByLabel(/kata sandi|password/i).fill(DEMO_PASSWORD);
    await page.locator('form button[type="submit"]').first().click();
    const ok = await expect
      .poll(hasSession, { timeout: 30_000, message: `session cookie after login as ${role}` })
      .toBe(true)
      .then(() => true)
      .catch(() => false);
    if (ok) break;
  }

  await page.goto(ROLE_HOME[role], { waitUntil: "networkidle" });
  await expect.poll(() => new URL(page.url()).pathname, { timeout: 20_000 }).toMatch(account.home);
}

/** No horizontal page overflow at the current viewport. */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflow, "page should not overflow horizontally").toBe(false);
}

/** Assert the app never renders a fatal error dialog (dev overlay is ignored). */
export async function expectNoErrorOverlay(page: Page) {
  // Next dev shows a devtools badge via <nextjs-portal>; only fail on a real error dialog.
  await expect(page.getByText(/application error|unhandled runtime error|a client-side exception/i)).toHaveCount(0);
}