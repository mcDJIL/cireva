import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3101";
const isCI = !!process.env.CI;

/**
 * T19.3 E2E configuration. Runs the real Next.js app against the configured
 * Supabase (hosted dev) with real APIs and demo accounts. No mocked business
 * responses. The web server is started explicitly (see npm run e2e) so the
 * suite can also target a hosted URL via E2E_BASE_URL.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: isCI,
  retries: 0,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { outputFolder: ".cache/e2e-report", open: "never" }], ["json", { outputFile: ".cache/e2e-results.json" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    launchOptions: {
      args: process.env.CI ? [] : ["--disable-features=Translate,BackForwardCache"],
    },
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 5"] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        // Dedicated production build on a separate port so it never collides
        // with a developer's `next dev` on :3000. Origin checks use APP_URL.
        command: "npm run build && npm run start -- -p 3101",
        cwd: "./apps/web",
        url: "http://localhost:3101",
        timeout: 300_000,
        reuseExistingServer: false,
        stdout: "pipe",
        stderr: "pipe",
        env: {
          APP_URL: "http://localhost:3101",
        },
      },
});