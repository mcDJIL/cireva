import assert from "node:assert/strict";
import { test } from "node:test";
import { brandPeriods, percentDelta } from "../../apps/web/lib/brand/period.ts";

test("brand periods use WIB month-to-date and a matching previous window", () => {
  const periods = brandPeriods(Date.UTC(2026, 5, 15, 3, 0, 0));
  assert.deepEqual(periods.current, { from: "2026-06-01", to: "2026-06-16" });
  assert.deepEqual(periods.previous, { from: "2026-05-17", to: "2026-06-01" });
});

test("brand periods roll over month and year boundaries near midnight WIB", () => {
  const periods = brandPeriods(Date.UTC(2027, 0, 1, 0, 30, 0));
  assert.deepEqual(periods.current, { from: "2027-01-01", to: "2027-01-02" });
  assert.deepEqual(periods.previous, { from: "2026-12-31", to: "2027-01-01" });
});

test("percent delta hides comparison when the previous window is empty", () => {
  assert.equal(percentDelta(50, 0), null);
  assert.equal(percentDelta(120, 100), 20);
  assert.equal(percentDelta(90, 100), -10);
  assert.equal(percentDelta(Number.NaN, 100), null);
});
