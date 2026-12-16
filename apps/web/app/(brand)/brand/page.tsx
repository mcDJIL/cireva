import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { brandMetricsQuery, getBrandMetrics } from "@/lib/brand/service";
import { listCampaigns } from "@/lib/brand/finance";
import { brandPeriods, percentDelta } from "@/lib/brand/period";
import { AllocationModal } from "@/components/brand/allocation-modal";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";

export const metadata: Metadata = {
  title: "Dashboard Brand",
};

const id = "id-ID";
const units = (value: number) => new Intl.NumberFormat(id).format(value);
const kg = (grams: number) => `${new Intl.NumberFormat(id, { maximumFractionDigits: 1 }).format(grams / 1000)} kg`;
const pct = (rate: number) => new Intl.NumberFormat(id, { style: "percent", maximumFractionDigits: 1 }).format(rate);
const rupiah = (value: number) => new Intl.NumberFormat(id, { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const dayLabel = (date: string) => new Intl.DateTimeFormat(id, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
const rangeLabel = (from: string, to: string) => {
  const options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", timeZone: "UTC" };
  return `${new Intl.DateTimeFormat(id, options).format(new Date(`${from}T00:00:00Z`))} – ${new Intl.DateTimeFormat(id, { ...options, year: "numeric" }).format(new Date(`${to}T00:00:00Z`))}`;
};

const RECOVERY_REASONS: Record<string, string> = {
  NO_COLLECTIONS: "Belum ada setoran pada periode ini",
  COHORT_MISMATCH: "Batch berisi item di luar filter periode",
  INCOMPLETE_COVERAGE: "Batch belum menutup seluruh item kohort",
  MASS_DISCREPANCY: "Terdapat selisih massa pada penerimaan batch",
};

function StatCard({ label, chip, chipTone = "neutral", value, valueState, sub, strip }: {
  label: string; chip: string; chipTone?: "neutral" | "demo" | "success";
  value?: string; valueState?: "loading" | "error" | "empty"; sub: string; strip: "brand" | "mix" | "gold";
}) {
  return <div className="ui-card metric-card grid content-between gap-3">
    <div className="flex items-start justify-between gap-2">
      <p className="font-heading text-sm font-bold">{label}</p>
      <Badge tone={chipTone}>{chip}</Badge>
    </div>
    {value ? <p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{value}</p>
      : valueState === "loading" ? <span className="ui-skeleton !my-0 !w-32" aria-hidden="true" />
      : valueState === "empty" ? <p className="font-heading text-[1.75rem] leading-tight font-extrabold">0</p>
      : <p className="ui-field-hint" role="status">Metrik belum dapat dimuat</p>}
    <p className="ui-field-hint">{sub}</p>
    <span className={`metric-strip metric-strip-${strip}`} aria-hidden="true" />
  </div>;
}

function CirculationChart({ series, periodLabel }: { series: Array<{ date: string; collected_units: number }>; periodLabel: string }) {
  if (series.length === 0) {
    return <div className="ui-state"><p className="ui-state-title">Belum ada pengumpulan</p><p className="ui-muted">Tren unit terkumpul akan muncul setelah ada setoran terverifikasi pada periode ini.</p></div>;
  }
  const width = 640, height = 240, left = 44, bottom = 28, top = 8;
  const max = Math.max(1, ...series.map((point) => point.collected_units));
  const stepX = series.length > 1 ? (width - left - 12) / (series.length - 1) : 0;
  const y = (value: number) => top + (1 - value / max) * (height - top - bottom);
  const points = series.map((point, index) => [left + index * stepX, y(point.collected_units)] as const);
  const line = points.map(([x, py], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${py.toFixed(1)}`).join(" ");
  const area = `${line} L${points.at(-1)![0].toFixed(1)},${(height - bottom).toFixed(1)} L${points[0][0].toFixed(1)},${(height - bottom).toFixed(1)} Z`;
  const gridValues = [0, max / 3, (2 * max) / 3, max];
  const compact = new Intl.NumberFormat(id, { notation: "compact" });
  const tickEvery = Math.max(1, Math.ceil(series.length / 6));
  return <figure className="grid gap-3">
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={`Grafik unit terkumpul per hari, ${periodLabel}`}>
      {gridValues.map((value) => <g key={value}>
        <line x1={left} x2={width - 8} y1={y(value)} y2={y(value)} stroke="var(--color-border)" strokeDasharray="4 4" />
        <text x={left - 8} y={y(value) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)">{compact.format(value)}</text>
      </g>)}
      <path d={area} fill="#0069481a" />
      <path d={line} fill="none" stroke="var(--color-brand)" strokeWidth="2.5" />
      {points.map(([px, py], index) => <circle key={index} cx={px} cy={py} r="4" fill="var(--color-surface)" stroke="var(--color-brand)" strokeWidth="2" />)}
      {series.map((point, index) => index % tickEvery === 0 || index === series.length - 1
        ? <text key={point.date} x={left + index * stepX} y={height - 8} textAnchor="middle" fontSize="11" fill="var(--color-muted)">{dayLabel(point.date)}</text> : null)}
    </svg>
    <figcaption>
      <span className="ui-field-hint flex items-center gap-2"><span className="size-2.5 rounded-full bg-[var(--color-brand)]" aria-hidden="true" /> Unit terkumpul per hari</span>
      <table className="sr-only"><caption>Unit kemasan terkumpul per hari</caption><thead><tr><th scope="col">Tanggal</th><th scope="col">Unit</th></tr></thead>
        <tbody>{series.map((point) => <tr key={point.date}><th scope="row">{dayLabel(point.date)}</th><td>{point.collected_units}</td></tr>)}</tbody></table>
    </figcaption>
  </figure>;
}

export default async function BrandHomePage() {
  const viewer = await requireRole(["BRAND"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const periods = brandPeriods();
  const productsQuery = db.from("products").select("id,name,sku,material_category");
  const [metrics, previous, campaigns, products] = await Promise.all([
    getBrandMetrics(db, brandMetricsQuery.parse(periods.current)).catch(() => null),
    getBrandMetrics(db, brandMetricsQuery.parse(periods.previous)).catch(() => null),
    listCampaigns(db, { limit: 10 }).catch(() => null),
    productsQuery.then((result) => result.data ?? []).then((rows) => rows, () => []),
  ]);

  const periodText = rangeLabel(periods.current.from, periods.current.to);
  const delta = metrics && previous ? percentDelta(metrics.collected_units, previous.collected_units) : null;
  const recovery = metrics?.recovery_rate ?? null;
  const recoveryReason = metrics?.recovery_rate_reason ? RECOVERY_REASONS[metrics.recovery_rate_reason] : null;
  const outcome = metrics?.outcome_period;
  // Honest fallback: while the collection cohort is not fully covered by closed
  // batches, the closed-batch mass ratio is shown and clearly labeled as such.
  const outcomeRatio = outcome && outcome.received_weight_g > 0 ? outcome.recovered_weight_g / outcome.received_weight_g : null;
  const displayed = recovery ?? outcomeRatio;
  const asOf = metrics ? new Intl.DateTimeFormat(id, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(metrics.as_of)) : null;
  const totalUnits = metrics ? metrics.collection_series.reduce((sum: number, point: { collected_units: number }) => sum + point.collected_units, 0) : 0;

  return <div className="brand-home">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="grid max-w-2xl gap-2">
        <Badge tone="demo">Portal produsen</Badge>
        <h1>Dashboard Produsen & <span className="green-text">Sirkulasi Kemasan</span></h1>
        <p className="ui-muted">Pantau pengumpulan kemasan, tingkat pemulihan, dan alokasi biaya program berdasarkan verifikasi fisik mitra — bukan estimasi emisi.</p>
      </div>
      <div className="ui-card flex flex-wrap items-center gap-2 !py-3">
        <span className="size-2.5 rounded-full bg-[var(--color-brand)]" aria-hidden="true" />
        <p className="font-heading text-sm font-bold">{periodText}</p>
        {recovery !== null ? <span className="ui-badge ui-tone-success">Pemulihan {pct(recovery)}</span>
          : outcomeRatio !== null ? <span className="ui-badge ui-tone-neutral">Pemulihan {pct(outcomeRatio)} (batch)</span>
          : <span className="ui-badge ui-tone-warning">Pemulihan N/A</span>}
      </div>
    </header>

    <section className="brand-stats" aria-label="Ringkasan periode">
      <StatCard label="Kemasan Terkumpul" chip="AKTUAL" value={metrics ? `${units(metrics.collected_units)} unit` : undefined}
        valueState={metrics ? (metrics.collected_units === 0 ? "empty" : undefined) : "error"}
        sub={delta !== null ? `${delta > 0 ? "+" : ""}${new Intl.NumberFormat(id, { maximumFractionDigits: 1 }).format(delta)}% vs periode lalu` : "Bandingkan dengan periode sebelumnya belum tersedia"} strip="brand" />
      <StatCard label="Berat Terkumpul" chip="GRAM AKTUAL" value={metrics ? kg(metrics.collected_weight_g) : undefined}
        valueState={metrics ? undefined : "error"} sub="Ditimbang mitra saat penerimaan fisik, bukan estimasi" strip="mix" />
      <StatCard label="Tingkat Pemulihan" chip={recovery !== null ? "PEMULIHAN" : displayed !== null ? "BATCH SELESAI" : "PEMULIHAN"} chipTone={recovery !== null ? "neutral" : displayed !== null ? "demo" : "neutral"}
        value={displayed !== null ? pct(displayed) : undefined}
        valueState={displayed !== null ? undefined : (metrics ? "empty" : "error")}
        sub={recovery !== null ? `${kg(metrics!.recovered_weight_g)} pulih dari kohort batch lengkap`
          : outcomeRatio !== null ? `${kg(outcome!.recovered_weight_g)} pulih dari ${kg(outcome!.received_weight_g)} diterima pada batch yang sudah ditutup; kohort penuh menunggu batch menutup seluruh item`
          : recoveryReason ?? "N/A tanpa kohort batch lengkap"} strip="brand" />
      <StatCard label="Biaya Program" chip="AKTIF" chipTone="demo" value={metrics ? rupiah(metrics.program_cost_rp) : undefined}
        valueState={metrics ? undefined : "error"} sub={metrics ? `Termasuk komisi mitra ${rupiah(metrics.partner_compensation_rp)} (insentif program)` : "Nilai dari ledger"} strip="gold" />
    </section>

    <div className="brand-columns">
      <section className="ui-card grid gap-4" aria-label="Tren pengumpulan">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <h2 className="text-lg">Tren Pengumpulan Kemasan</h2>
            <p className="ui-field-hint">Pertumbuhan pemulihan harian ({periodText}) · total {units(totalUnits)} unit</p>
          </div>
          <span className="ui-badge ui-tone-success flex items-center gap-1.5"><Icon name="chart" size={12} /> Data verifikasi mitra</span>
        </div>
        {metrics
          ? <CirculationChart series={metrics.collection_series} periodLabel={periodText} />
          : <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman atau periksa kembali akses brand Anda.</p></div>}
      </section>

      <section className="ui-card grid content-start gap-4" aria-label="Status pemulihan dan laporan">
        <div className="grid gap-1">
          <h2 className="text-lg">Status Pemulihan & Laporan</h2>
          <p className="ui-field-hint">Rasio pemulihan hanya dihitung pada kohort batch yang lengkap dan tanpa selisih massa.</p>
        </div>
        <div className="flex flex-wrap items-center gap-4 rounded-[var(--radius-card)] bg-[var(--color-mint)] p-4">
          {recovery !== null ? <div className="donut !h-24 !w-24" style={{ background: `conic-gradient(var(--color-brand) 0 ${Math.round(recovery * 360)}deg, var(--color-border) ${Math.round(recovery * 360)}deg 100%)` }} role="img" aria-label={`Tingkat pemulihan ${pct(recovery)}`}>
            <span className="text-center"><strong className="block text-lg">{pct(recovery)}</strong><span className="text-[.625rem] tracking-wide uppercase">Terpulih</span></span>
          </div> : <div className="donut !h-24 !w-24" role="img" aria-label="Tingkat pemulihan tidak tersedia">
            <span className="text-center"><strong className="block text-lg">N/A</strong><span className="text-[.625rem] tracking-wide uppercase">Pemulihan</span></span>
          </div>}
          <div className="grid min-w-0 flex-1 gap-1">
            <p className="font-heading text-sm font-bold">{recovery !== null ? "Rasio pemulihan kohort" : "Rasio belum dapat dihitung"}</p>
            <p className="ui-field-hint">{recovery !== null
              ? `${kg(metrics!.recovered_weight_g)} pulih dari ${kg(metrics!.collected_weight_g)} terkumpul.`
              : recoveryReason ?? "Menunggu kelengkapan batch pengolahan."}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] bg-[var(--color-surface-subtle)] p-4">
          <span className="grid size-10 flex-none place-items-center rounded-[var(--radius-control)] bg-[var(--color-success-bg)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="box" size={18} /></span>
          <div className="grid min-w-0 flex-1 gap-0.5">
            <p className="font-heading text-sm font-bold">{outcome ? `${units(outcome.batch_count)} batch diproses` : "Batch belum dapat dihitung"}</p>
            <p className="ui-field-hint">{outcome ? `${kg(outcome.received_weight_g)} diterima · ${kg(outcome.recovered_weight_g)} pulih · ${kg(outcome.residual_weight_g)} sisa` : "Menunggu data pengolahan"}{asOf ? ` · data per ${asOf} WIB` : ""}</p>
          </div>
        </div>
        <a href={`/api/v1/brand/reports.csv?from=${periods.current.from}&to=${periods.current.to}`} download
          className="ui-button ui-button-primary ui-full-width"><Icon name="doc" size={16} /> Unduh Laporan CSV ({periodText})</a>
        <AllocationModal campaigns={campaigns ? campaigns.items.map((campaign: { campaign_id: string; name: string; status: string; funded_rp: number; committed_rp: number; available_rp: number; version: number }) => ({
          id: campaign.campaign_id, name: campaign.name, status: campaign.status,
          funded_rp: campaign.funded_rp, committed_rp: campaign.committed_rp, available_rp: campaign.available_rp, version: campaign.version,
        })) : null} products={products.map((product: { id: string; name: string; sku: string; material_category: string }) => ({ id: product.id, name: product.name, sku: product.sku, material_category: String(product.material_category) }))} />
        <p className="ui-field-hint">Angka rupiah adalah alokasi program di ledger, bukan pencairan nyata; laporan CSV memakai cakupan dan periode yang sama dengan kartu di atas.</p>
      </section>
    </div>
  </div>;
}

export const instant = false;
