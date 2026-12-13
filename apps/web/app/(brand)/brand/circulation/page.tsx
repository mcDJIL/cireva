import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { brandBatchesQuery, brandMetricsQuery, getBrandMetrics, listBrandBatches } from "@/lib/brand/service";
import { brandPeriods } from "@/lib/brand/period";
import { Badge } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import { BatchDetailModal } from "@/components/brand/batch-detail-modal";

export const metadata: Metadata = {
  title: "Sirkulasi Kemasan",
};

const id = "id-ID";
const units = (value: number) => new Intl.NumberFormat(id).format(value);
const kg = (grams: number) => `${new Intl.NumberFormat(id, { maximumFractionDigits: 1 }).format(grams / 1000)} kg`;
const pct = (rate: number) => new Intl.NumberFormat(id, { style: "percent", maximumFractionDigits: 1 }).format(rate);
const MATERIAL_LABEL: Record<string, string> = {
  GLASS: "Kaca", PET: "PET", HDPE: "HDPE", PP: "PP", PMMA: "Akrilik", ALUMINIUM: "Aluminium", MIXED: "Campuran", UNKNOWN: "Tidak dikenal",
};
const RECOVERY_REASONS: Record<string, string> = {
  NO_COLLECTIONS: "Belum ada setoran pada periode ini",
  COHORT_MISMATCH: "Batch berisi item di luar filter periode",
  INCOMPLETE_COVERAGE: "Batch belum menutup seluruh item kohort",
  MASS_DISCREPANCY: "Terdapat selisih massa pada penerimaan batch",
};
const MATERIAL_COLORS = ["var(--color-brand)", "var(--color-nav-active)", "var(--color-accent)", "var(--color-accent-end)", "#72857b", "#a82828", "#5c6b64", "#95d3ba"];

export default async function CirculationPage() {
  const viewer = await requireRole(["BRAND"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const periods = brandPeriods();
  const [metrics, batches] = await Promise.all([
    getBrandMetrics(db, brandMetricsQuery.parse(periods.current)).catch(() => null),
    listBrandBatches(db, brandBatchesQuery.parse({ ...periods.current, limit: 100 })).catch(() => null),
  ]);

  const list = batches?.items ?? [];
  const running = list.filter((batch) => ["OPEN", "IN_TRANSIT", "RECEIVED"].includes(batch.status)).length;
  const outcome = metrics?.outcome_period;
  const asOf = metrics ? new Intl.DateTimeFormat(id, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(metrics.as_of)) : null;
  const recovery = metrics?.recovery_rate ?? null;
  const recoveryReason = metrics?.recovery_rate_reason ? RECOVERY_REASONS[metrics.recovery_rate_reason] : null;

  const materialTotals = new Map<string, number>();
  for (const batch of list) {
    materialTotals.set(batch.material_category, (materialTotals.get(batch.material_category) ?? 0) + batch.collected_weight_g);
  }
  const materialTotal = [...materialTotals.values()].reduce((sum, value) => sum + value, 0);
  const materials = [...materialTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([material, weight], index) => ({
      material, label: MATERIAL_LABEL[material] ?? material, weight,
      share: materialTotal > 0 ? Math.round((weight / materialTotal) * 100) : 0,
      color: MATERIAL_COLORS[index % MATERIAL_COLORS.length],
    }));

  const csvHref = `/api/v1/brand/reports.csv?from=${periods.current.from}&to=${periods.current.to}`;

  return <div className="brand-home">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="grid max-w-2xl gap-2">
        <div className="flex flex-wrap gap-2">
          <Badge tone="demo">Loop sirkuler · AI visual & titik mitra</Badge>
          <Badge tone="neutral">Scope brand aktif Anda</Badge>
        </div>
        <h1>Sirkulasi & <span className="green-text">Alur Kemasan</span></h1>
        <p className="ui-muted">Pantau setoran terverifikasi mitra, proses batch, dan pemulihan gram aktual — dari data klaim nyata, bukan estimasi emisi.</p>
      </div>
      <div className="ui-card flex flex-wrap items-center gap-2 !py-3">
        <span className="size-2.5 rounded-full bg-[var(--color-brand)]" aria-hidden="true" />
        <p className="font-heading text-sm font-bold">Batch tercatat: {list.length}</p>
        {asOf ? <span className="ui-field-hint">per {asOf} WIB</span> : null}
      </div>
    </header>

    <section className="brand-stats" aria-label="Ringkasan sirkulasi">
      {[
        { label: "Kemasan Diterima", chip: "KOLEKSI", chipTone: "neutral" as const,
          value: metrics ? `${units(metrics.collected_units)} unit` : undefined,
          valueState: metrics ? (metrics.collected_units === 0 ? "empty" as const : undefined) : "error" as const,
          sub: metrics ? `${kg(metrics.collected_weight_g)} · ditimbang mitra saat verifikasi fisik` : "Menunggu data", strip: "brand" as const },
        { label: "Batch Tercatat", chip: "BATCH", chipTone: "neutral" as const,
          value: metrics ? units(list.length) : undefined,
          valueState: metrics ? (list.length === 0 ? "empty" as const : undefined) : "error" as const,
          sub: metrics ? `${running} batch berjalan (persiapan, pengiriman, atau diterima pengolah)` : "Menunggu data", strip: "mix" as const },
        { label: "Dipulihkan", chip: "OUTCOME", chipTone: "neutral" as const,
          value: metrics ? kg(metrics.recovered_weight_g) : undefined,
          valueState: metrics ? undefined : "error" as const,
          sub: "Massa pemulihan tercatat per batch oleh pengolah, bukan per botol", strip: "brand" as const },
        { label: "Rasio Pemulihan", chip: "RASIO", chipTone: "demo" as const,
          value: recovery !== null ? pct(recovery) : undefined,
          valueState: recovery !== null ? undefined : (metrics ? "empty" as const : "error" as const),
          sub: recovery !== null ? `${kg(metrics!.recovered_weight_g)} pulih dari kohort batch lengkap` : `${recoveryReason ?? "N/A"} · return rate: N/A (belum ada data distribusi)`, strip: "gold" as const },
      ].map((card) => <div key={card.label} className="ui-card metric-card grid content-between gap-3">
        <div className="flex items-start justify-between gap-2">
          <p className="font-heading text-sm font-bold">{card.label}</p>
          <Badge tone={card.chipTone}>{card.chip}</Badge>
        </div>
        {card.value ? <p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{card.value}</p>
          : card.valueState === "empty" ? <p className="font-heading text-[1.75rem] leading-tight font-extrabold">0</p>
          : <p className="ui-field-hint" role="status">Metrik belum dapat dimuat</p>}
        <p className="ui-field-hint">{card.sub}</p>
        <span className={`metric-strip metric-strip-${card.strip}`} aria-hidden="true" />
      </div>)}
    </section>

    <div className="brand-columns">
      <section className="ui-card grid gap-5" aria-label="Komposisi material dan tahapan">
        <div className="grid gap-1">
          <h2 className="text-lg">Tahapan Sirkulasi & Komposisi Material</h2>
          <p className="ui-field-hint">Pelacakan alur kemasan dari setoran terverifikasi hingga pemulihan gram aktual.</p>
        </div>
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="font-heading text-xs font-bold tracking-[.12em] text-[var(--color-muted)] uppercase">Alur konversi batch periode ini</p>
            <p className="text-sm font-bold text-[var(--color-brand)]">{recovery !== null ? `Retensi kohort: ${pct(recovery)}` : "Retensi kohort: N/A"}</p>
          </div>
          <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { no: "01", icon: "scan" as const, title: "Setoran diterima", body: "Klaim diterima mitra", value: metrics ? `${units(metrics.collected_units)} unit` : "—" },
              { no: "02", icon: "box" as const, title: "Diterima pengolah", body: "Total massa batch", value: outcome ? kg(outcome.received_weight_g) : "—" },
              { no: "03", icon: "recycle" as const, title: "Dipulihkan", body: "Pemulihan gram aktual", value: outcome ? kg(outcome.recovered_weight_g) : "—" },
              { no: "04", icon: "scale" as const, title: "Residu", body: "Sisa massa diungkap jujur", value: outcome ? kg(outcome.residual_weight_g) : "—" },
            ].map((step) => <li key={step.no} className="grid gap-2 rounded-[var(--radius-card)] bg-[var(--color-surface-subtle)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-brand)]" aria-hidden="true"><Icon name={step.icon} size={17} /></span>
                <span className="font-heading text-xs font-bold text-[var(--color-muted)]">{step.no}</span>
              </div>
              <p className="font-heading text-sm font-bold">{step.title}</p>
              <p className="ui-field-hint">{step.body}</p>
              <p className="ui-badge ui-tone-neutral w-fit">{step.value}</p>
            </li>)}
          </ol>
        </div>
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-heading text-xs font-bold tracking-[.12em] text-[var(--color-muted)] uppercase">Distribusi material batch tercatat</p>
            <p className="ui-field-hint">{materialTotal > 0 ? `${kg(materialTotal)} total` : "Belum ada batch"}</p>
          </div>
          {materialTotal > 0 ? <div className="flex h-3 overflow-hidden rounded-full" role="img" aria-label="Distribusi material batch">
            {materials.map((item) => <span key={item.material} style={{ width: `${item.share}%`, background: item.color }} />)}
          </div> : <div className="h-3 rounded-full bg-[var(--color-border)]" />}
          <ul className="grid gap-3 sm:grid-cols-2">
            {materials.map((item) => <li key={item.material} className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] p-3">
              <span className="flex items-center gap-2 text-sm"><span className="size-2.5 rounded-full" style={{ background: item.color }} aria-hidden="true" /><span><strong className="font-heading">{item.label}</strong><span className="ui-field-hint block">{item.share}% dari massa batch</span></span></span>
              <span className="text-sm font-bold tabular-nums">{kg(item.weight)}</span>
            </li>)}
          </ul>
          <p className="ui-field-hint">Dihitung dari {list.length} batch tercatat pada periode ini (data demo · snapshot kueri, bukan metrik langsung{asOf ? ` · per ${asOf} WIB` : ""}).</p>
        </div>
      </section>

      <section className="ui-card grid content-start gap-4" aria-label="Batch dan titik mitra">
        <div className="grid gap-1">
          <h2 className="text-lg">Batch & Titik Mitra Aktif</h2>
          <p className="ui-field-hint">Monitoring status logistik sirkular dan partisipasi mitra pada periode terpilih.</p>
        </div>
        {list.length === 0 ? <div className="ui-state">
          <p className="ui-state-title">Belum ada batch</p>
          <p className="ui-muted">Batch muncul setelah mitra mengelompokkan klaim diterima pada periode ini.</p>
        </div> : <ul className="grid gap-3">
          {list.slice(0, 4).map((batch) => {
            const share = batch.received_weight_g && batch.received_weight_g > 0 && batch.recovered_weight_g !== null
              ? Math.round((batch.recovered_weight_g / batch.received_weight_g) * 100) : null;
            return <li key={batch.batch_id} className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-heading text-sm font-bold">#{batch.batch_id.slice(0, 8)}</p>
                <span className="flex items-center gap-2"><StatusChip kind="batch" status={batch.status} /><span className="text-sm font-bold tabular-nums">{share === null ? "—" : `${share}%`}</span></span>
              </div>
              <p className="ui-field-hint">{MATERIAL_LABEL[batch.material_category] ?? batch.material_category} · {batch.item_count} unit · {kg(batch.collected_weight_g)} terkumpul · laju kembali massa</p>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--color-border)]"><div className="h-full rounded-full" style={{ width: `${share ?? 0}%`, background: batch.status === "PARTIALLY_RECOVERED" ? "var(--color-accent)" : "var(--color-brand)" }} /></div>
            </li>;
          })}
        </ul>}
        <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] bg-[var(--color-mint)] p-4">
          <span className="grid size-10 flex-none place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="pin" size={18} /></span>
          <div className="grid min-w-0 flex-1 gap-0.5">
            <p className="font-heading text-sm font-bold">{metrics ? `${metrics.participating_partner_count} organisasi mitra berpartisipasi` : "Partisipasi mitra belum dapat dihitung"}</p>
            <p className="ui-field-hint">Jadwal penjemputan mengikuti kesepakatan mitra; titik pengumpulan bersifat demo.</p>
          </div>
        </div>
        <div className="ui-actions">
          <a href={csvHref} download className="ui-button ui-button-primary flex-1"><Icon name="doc" size={16} /> Ekspor Data Sirkulasi</a>
          <BatchDetailModal batches={list.map((batch) => ({
            batch_id: batch.batch_id, material_category: String(batch.material_category), status: String(batch.status),
            item_count: batch.item_count, collected_weight_g: batch.collected_weight_g, received_weight_g: batch.received_weight_g,
            recovered_weight_g: batch.recovered_weight_g, residual_weight_g: batch.residual_weight_g,
            receipt_difference_g: batch.receipt_difference_g, unaccounted_weight_g: batch.unaccounted_weight_g,
            first_collected_at: batch.first_collected_at, last_collected_at: batch.last_collected_at, is_demo: batch.is_demo,
          }))} csvHref={csvHref} />
        </div>
        <p className="ui-field-hint">Ekspor CSV memakai periode yang sama ({periods.current.from} s/d {periods.current.to} WIB); massa pemulihan diekspor per batch, tidak diulang per klaim.</p>
      </section>
    </div>
  </div>;
}

export const instant = false;
