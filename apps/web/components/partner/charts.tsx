"use client";

export type DayBucket = { key: string; label: string; full: string; accepted: number; rejected: number };

/** Grouped bar chart for physical receipts over recent WIB days. Values are real server aggregates. */
export function DailyReceiptChart({ days }: { days: DayBucket[] }) {
  const max = Math.max(1, ...days.map((day) => Math.max(day.accepted, day.rejected)));
  return (
    <div>
      <div className="flex items-end gap-2 sm:gap-3" role="img" aria-label={`Grafik setoran harian: ${days.map((day) => `${day.full} ${day.accepted} diterima, ${day.rejected} ditolak`).join("; ")}`}>
        {days.map((day, index) => (
          <div key={day.full} className="group flex min-w-0 flex-1 flex-col items-center gap-2">
            <div className="relative flex h-36 w-full items-end justify-center gap-1 rounded-xl bg-[#f8fbf9] px-1.5 pt-6 pb-1 transition-colors duration-300 group-hover:bg-[#eef8f3]">
              <span className="pointer-events-none absolute -top-1 left-1/2 z-10 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-xl border border-[#d5e7de] bg-white px-2.5 py-1.5 text-center shadow-[0_12px_24px_-12px_rgba(2,21,13,0.35)] group-hover:block">
                <span className="block text-[0.625rem] font-bold text-[#131b2e]">{day.full}</span>
                <span className="block text-[0.625rem] font-semibold text-[#006948]">{day.accepted} diterima</span>
                <span className="block text-[0.625rem] font-semibold text-[#a82828]">{day.rejected} ditolak</span>
              </span>
              <span
                className="bar-anim w-1/2 max-w-5 rounded-t-md bg-[linear-gradient(180deg,#10b981,#006948)] transition-all duration-300 group-hover:brightness-110"
                style={{ height: `${day.accepted === 0 ? 2 : Math.max(8, (day.accepted / max) * 100)}%`, animationDelay: `${index * 70}ms` }}
              />
              <span
                className="bar-anim w-1/2 max-w-5 rounded-t-md bg-[linear-gradient(180deg,#f87171,#dc2626)] transition-all duration-300 group-hover:brightness-110"
                style={{ height: `${day.rejected === 0 ? 2 : Math.max(8, (day.rejected / max) * 100)}%`, animationDelay: `${index * 70 + 60}ms` }}
              />
            </div>
            <span className="truncate text-[0.625rem] font-semibold text-[#5c6b64]">{day.label}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-4 text-[0.6875rem] text-[#5c6b64]">
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#006948]" aria-hidden="true" /> Diterima fisik</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#dc2626]" aria-hidden="true" /> Ditolak</span>
        <span className="ml-auto font-semibold text-[#3d4a42]">Skala maks {max} setoran/hari</span>
      </div>
      <details className="mt-2 text-xs text-[#5c6b64]">
        <summary className="w-fit cursor-pointer rounded-full px-2 py-1 font-semibold text-[#006948] transition-colors hover:bg-[#ecfdf5]">Lihat data tabel</summary>
        <table className="mt-2 w-full text-left text-[0.6875rem]">
          <caption className="sr-only">Setoran harian diterima dan ditolak</caption>
          <thead><tr><th scope="col" className="py-1 pr-2 font-semibold">Tanggal</th><th scope="col" className="py-1 font-semibold">Diterima</th><th scope="col" className="py-1 font-semibold">Ditolak</th></tr></thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.full} className="border-t border-[#e2ece6]"><td className="py-1 pr-2">{day.full}</td><td className="py-1 tabular-nums">{day.accepted}</td><td className="py-1 tabular-nums">{day.rejected}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

export type DonutSegment = { label: string; value: number; color: string };

/** Conic-gradient donut with a text legend; segments are real batch status counts. */
export function BatchStatusDonut({ segments, total }: { segments: DonutSegment[]; total: number }) {
  let cursor = 0;
  const stops: string[] = [];
  for (const segment of segments) {
    if (segment.value <= 0) continue;
    const start = (cursor / Math.max(1, total)) * 360;
    cursor += segment.value;
    const end = (cursor / Math.max(1, total)) * 360;
    stops.push(`${segment.color} ${start.toFixed(2)}deg ${end.toFixed(2)}deg`);
  }
  const background = stops.length ? `conic-gradient(${stops.join(", ")})` : "conic-gradient(#e2ece6 0deg 360deg)";
  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative grid size-36 flex-none place-items-center" role="img" aria-label={`Distribusi status batch: ${segments.map((segment) => `${segment.label} ${segment.value}`).join(", ")}`}>
        <div className="animate-pop-in size-36 rounded-full shadow-[0_14px_28px_-16px_rgba(2,21,13,0.45)] transition-transform duration-500 hover:scale-105" style={{ background }} />
        <div className="absolute inset-[1.15rem] grid place-items-center rounded-full bg-white text-center shadow-inner">
          <div>
            <p className="font-heading text-2xl leading-none font-extrabold text-[#131b2e] tabular-nums">{total}</p>
            <p className="mt-1 text-[0.625rem] font-bold tracking-[0.12em] text-[#5c6b64] uppercase">batch</p>
          </div>
        </div>
      </div>
      <ul className="grid min-w-0 flex-1 gap-2">
        {segments.map((segment) => (
          <li key={segment.label} className="flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-xs transition-colors duration-200 hover:bg-[#f8fbf9]">
            <span className="flex min-w-0 items-center gap-2 text-[#3d4a42]">
              <span className="size-2.5 flex-none rounded-full" style={{ background: segment.color }} aria-hidden="true" />
              <span className="truncate">{segment.label}</span>
            </span>
            <span className="font-heading text-xs font-extrabold text-[#131b2e] tabular-nums">{segment.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Animated horizontal bars for accepted material weight (grams). */
export function MaterialBars({ items }: { items: Array<{ label: string; grams: number }> }) {
  const max = Math.max(1, ...items.map((item) => item.grams));
  if (items.length === 0) return null;
  return (
    <ul className="grid gap-3">
      {items.map((item, index) => (
        <li key={item.label} className="grid gap-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#131b2e]">{item.label}</span>
            <span className="font-heading font-bold text-[#006948] tabular-nums">{new Intl.NumberFormat("id-ID").format(item.grams)} g</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[#eef5f1]">
            <div
              className="animate-bar-x h-full rounded-full bg-[linear-gradient(90deg,#006948,#34d399)]"
              style={{ width: `${Math.max(6, (item.grams / max) * 100)}%`, animationDelay: `${index * 90}ms` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
