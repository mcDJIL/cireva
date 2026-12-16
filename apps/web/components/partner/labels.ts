export const MATERIAL_LABEL: Record<string, string> = {
  GLASS: "Kaca", PET: "PET", HDPE: "HDPE", PP: "PP", PMMA: "Akrilik", ALUMINIUM: "Aluminium", MIXED: "Campuran", UNKNOWN: "Tidak dikenal",
};

export const MATERIALS = [
  { value: "GLASS", label: "Kaca" },
  { value: "PET", label: "PET" },
  { value: "HDPE", label: "HDPE" },
  { value: "PP", label: "PP" },
  { value: "PMMA", label: "Akrilik" },
  { value: "ALUMINIUM", label: "Aluminium" },
  { value: "MIXED", label: "Campuran" },
  { value: "UNKNOWN", label: "Tidak dikenal" },
] as const;

const id = "id-ID";
export const grams = (value: number | null | undefined) => value === null || value === undefined ? "—" : `${new Intl.NumberFormat(id).format(value)} g`;
export const kg = (value: number | null | undefined) => value === null || value === undefined ? "—" : `${new Intl.NumberFormat(id, { maximumFractionDigits: 1 }).format(value / 1000)} kg`;
export const units = (value: number) => new Intl.NumberFormat(id).format(value);
export const rupiah = (value: number) => new Intl.NumberFormat(id, { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
export const wib = (value: string) => new Intl.DateTimeFormat(id, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));
export const dayLabel = (value: string) => new Intl.DateTimeFormat(id, { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(value));
export const pct = (recovered: number | null | undefined, received: number | null | undefined) =>
  recovered == null || received == null || received <= 0 ? null : Math.round((recovered / received) * 1000) / 10;

/** Today's WIB date range for receipt/day filters (half-open, WIB midnight). */
export function todayWib(nowMs: number = Date.now()) {
  const shifted = new Date(nowMs + 7 * 3_600_000);
  const iso = new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate())).toISOString().slice(0, 10);
  return iso;
}

/** WIB calendar day key (YYYY-MM-DD) for a timestamp. */
export function wibDayKey(value: string) {
  return new Date(Date.parse(value) + 7 * 3_600_000).toISOString().slice(0, 10);
}

/** Last 7 WIB calendar days (oldest first) as empty daily buckets for charts. */
export function last7WibDays(nowMs: number = Date.now()) {
  const shifted = new Date(nowMs + 7 * 3_600_000);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate() - (6 - index)));
    return {
      key: date.toISOString().slice(0, 10),
      label: new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "UTC" }).format(date),
      full: new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" }).format(date),
      accepted: 0,
      rejected: 0,
    };
  });
}