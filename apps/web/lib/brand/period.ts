const WIB_OFFSET_MS = 7 * 3_600_000;

/**
 * Month-to-date WIB period for brand metrics plus the matching immediately
 * preceding window of equal length. `from`/`to` are WIB calendar dates; the
 * metrics schema interprets them as 00:00 Asia/Jakarta (to exclusive).
 */
export function brandPeriods(nowMs: number = Date.now()) {
  const shifted = new Date(nowMs + WIB_OFFSET_MS);
  const tomorrowShifted = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate() + 1);
  const monthStartShifted = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), 1);
  const elapsedDays = Math.max(1, Math.round((tomorrowShifted - monthStartShifted) / 86_400_000));
  const iso = (shiftedMs: number) => new Date(shiftedMs).toISOString().slice(0, 10);
  return {
    current: { from: iso(monthStartShifted), to: iso(tomorrowShifted) },
    previous: { from: iso(monthStartShifted - elapsedDays * 86_400_000), to: iso(monthStartShifted) },
  };
}

/** Percentage change vs the previous window; null when the baseline is zero. */
export function percentDelta(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}
