import { test, expect, type Page } from "@playwright/test";
import { login, ROLE_HOME, type DemoRole } from "./helpers";

const WIDTHS = [300, 320, 360, 375, 390, 414, 480, 640, 768, 1024, 1280, 1440, 1920];

const PUBLIC_ROUTES = ["/", "/cara-kerja", "/fitur", "/bisnis", "/kalkulator", "/kemitraan", "/login", "/register"];

const ROLE_ROUTES: Record<DemoRole, string[]> = {
  consumer: ["/app", "/app/scan", "/app/history", "/app/rewards", "/app/profile"],
  brandA: ["/brand", "/brand/circulation", "/brand/ledger"],
  brandB: ["/brand", "/brand/circulation", "/brand/ledger"],
  partner: ["/partner", "/partner/verify", "/partner/batches", "/partner/processing", "/partner/history", "/partner/insentif", "/partner/profile"],
  processor: ["/partner", "/partner/processing", "/partner/history"],
  admin: ["/admin", "/admin/reviews", "/admin/applications", "/admin/claims", "/admin/users", "/admin/organizations", "/admin/audit", "/admin/profile"],
};

/** Detect layout defects at the current viewport. Returns a list of human-readable issues. */
async function detectIssues(page: Page, width: number, route: string): Promise<string[]> {
  return page.evaluate((vw) => {
    const issues: string[] = [];
    const doc = document.documentElement;
    // 1) Horizontal page overflow.
    if (doc.scrollWidth > doc.clientWidth + 1) {
      issues.push(`page overflow: scrollWidth ${doc.scrollWidth} > clientWidth ${doc.clientWidth}`);
    }
    // 2) Elements clipped beyond the right edge or with a negative left edge.
    const all = document.querySelectorAll<HTMLElement>("body *");
    let clipped = 0;
    const clippedSamples: string[] = [];
    for (const el of all) {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || style.position === "fixed") continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      // Ignore intentional horizontal scrollers (tables/charts with overflow auto).
      let scroller = el.parentElement;
      let insideScroller = false;
      while (scroller && scroller !== document.body) {
        const s = getComputedStyle(scroller);
        if (/(auto|scroll)/.test(s.overflowX)) { insideScroller = true; break; }
        scroller = scroller.parentElement;
      }
      if (insideScroller) continue;
      const rightOverflow = rect.right > vw + 1;
      const leftOverflow = rect.left < -1;
      if (rightOverflow || leftOverflow) {
        clipped += 1;
        if (clippedSamples.length < 3) {
          clippedSamples.push(`${el.tagName.toLowerCase()}.${(el.className || "").toString().split(" ").slice(0, 2).join(".")} [${Math.round(rect.left)}..${Math.round(rect.right)}]`);
        }
      }
    }
    if (clipped > 0) issues.push(`${clipped} element(s) outside viewport: ${clippedSamples.join("; ")}`);
    return issues;
  }, width);
}

test.describe("Responsive audit", () => {
  for (const width of WIDTHS) {
    test(`public routes @ ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const failures: string[] = [];
      for (const route of PUBLIC_ROUTES) {
        await page.goto(route, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});
        const issues = await detectIssues(page, width, route);
        for (const issue of issues) failures.push(`${route}: ${issue}`);
      }
      expect(failures, `\n${failures.join("\n")}`).toEqual([]);
    });
  }

  for (const role of Object.keys(ROLE_ROUTES) as DemoRole[]) {
    test(`role ${role} routes across widths`, async ({ page }) => {
      test.setTimeout(300_000);
      await page.setViewportSize({ width: 390, height: 900 });
      await login(page, role);
      const failures: string[] = [];
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        for (const route of ROLE_ROUTES[role]) {
          await page.goto(route, { waitUntil: "domcontentloaded" });
          await page.waitForLoadState("networkidle").catch(() => {});
          // Skip routes the role is denied (shows AccessDenied) — still check overflow.
          const issues = await detectIssues(page, width, route);
          for (const issue of issues) failures.push(`${width}px ${route}: ${issue}`);
        }
      }
      expect(failures, `\n${failures.join("\n")}`).toEqual([]);
    });
  }
});