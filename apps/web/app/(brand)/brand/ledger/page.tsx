import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { brandMetricsQuery, getBrandMetrics } from "@/lib/brand/service";
import { listCampaigns, listLedger, listRates, ledgerQuery } from "@/lib/brand/finance";
import { brandPeriods } from "@/lib/brand/period";
import { TopUpModal } from "@/components/brand/topup-modal";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import type { Database } from "@/lib/db/types";

export const metadata: Metadata = {
  title: "Alokasi & Insentif Kemasan",
};

const locale = "id-ID";
const rupiah = (value: number) => new Intl.NumberFormat(locale, { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const units = (value: number) => new Intl.NumberFormat(locale).format(value);
const compact = (value: number) => new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(value);
const dateTimeLabel = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));
const rangeLabel = (from: string, to: string) => {
  const options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", timeZone: "UTC" };
  return `${new Intl.DateTimeFormat(locale, options).format(new Date(`${from}T00:00:00Z`))} – ${new Intl.DateTimeFormat(locale, { ...options, year: "numeric" }).format(new Date(`${to}T00:00:00Z`))}`;
};

type LedgerEvent = Database["public"]["Enums"]["ledger_event_type"];

const EVENT_META: Record<LedgerEvent, { label: string; icon: "coins" | "recycle" | "user" | "box" | "doc"; tone: "mint" | "amber" | "slate" }> = {
  DEMO_FUNDING: { label: "Pendanaan Kampanye", icon: "coins", tone: "mint" },
  CONSUMER_POINTS_CREDIT: { label: "Poin Konsumen", icon: "recycle", tone: "amber" },
  CONSUMER_COST_EARNED: { label: "Insentif Konsumen", icon: "recycle", tone: "amber" },
  PARTNER_FEE_EARNED: { label: "Komisi Mitra", icon: "user", tone: "slate" },
  PROCESSOR_FEE_RESERVED: { label: "Cadangan Pengolah", icon: "box", tone: "amber" },
  PROCESSOR_RESERVE_RELEASE: { label: "Pelepasan Cadangan Pengolah", icon: "box", tone: "slate" },
  PROCESSOR_FEE_EARNED: { label: "Insentif Pengolah", icon: "box", tone: "amber" },
  PLATFORM_FEE_EARNED: { label: "Biaya Platform", icon: "doc", tone: "slate" },
  REWARD_POINTS_DEBIT: { label: "Penukaran Poin", icon: "recycle", tone: "amber" },
  CORRECTION: { label: "Koreksi", icon: "doc", tone: "slate" },
};

const FILTERS: Array<{ label: string; event?: LedgerEvent }> = [
  { label: "Semua Transaksi" },
  { label: "Top-Up Dana", event: "DEMO_FUNDING" },
  { label: "Insentif Konsumen", event: "CONSUMER_COST_EARNED" },
  { label: "Komisi Mitra", event: "PARTNER_FEE_EARNED" },
];

function rowTone(tone: "mint" | "amber" | "slate") {
  return tone === "mint" ? "bg-[var(--color-success-bg)] text-[var(--color-brand)]"
    : tone === "amber" ? "bg-[var(--color-warning-bg)] text-[var(--color-warning)]"
    : "bg-[var(--color-surface-subtle)] text-[var(--color-muted)]";
}

/** Funding credits grow the budget; allocations and reserve offsets deplete it. */
function signedAmount(event: LedgerEvent, direction: "CREDIT" | "DEBIT", amount: number) {
  const sign = event === "DEMO_FUNDING" || event === "PROCESSOR_RESERVE_RELEASE" ? "+" : "−";
  return `${sign}${rupiah(amount)}`;
}

export default async function BrandLedgerPage({ searchParams }: { searchParams: Promise<{ event?: string; cursor?: string }> }) {
  const viewer = await requireRole(["BRAND"]);
  if (!viewer) return <AccessDenied />;
  const params = await searchParams;
  const active = FILTERS.find((filter) => filter.event === params.event);
  const db = await createSupabaseServerClient();
  const periods = brandPeriods();

  // The cursor is opaque base64url {created_at,id}; decode defensively.
  let cursor: { created_at: string; id: string } | undefined;
  if (params.cursor) {
    try {
      const parsed = JSON.parse(Buffer.from(params.cursor, "base64url").toString("utf8")) as { created_at?: unknown; id?: unknown };
      if (typeof parsed.created_at === "string" && typeof parsed.id === "string") cursor = { created_at: parsed.created_at, id: parsed.id };
    } catch { cursor = undefined; }
  }

  // ledgerQuery applies the same WIB transforms as the API contract.
  const cursorParam = cursor ? Buffer.from(JSON.stringify(cursor)).toString("base64url") : undefined;
  const [metrics, campaigns, ledger, products] = await Promise.all([
    getBrandMetrics(db, brandMetricsQuery.parse(periods.current)).catch(() => null),
    listCampaigns(db, { limit: 10 }).catch(() => null),
    listLedger(db, ledgerQuery.parse({
      from: periods.current.from, to: periods.current.to, limit: 10,
      ...(active?.event ? { event_type: active.event } : {}),
      ...(cursorParam ? { cursor: cursorParam } : {}),
    })).catch(() => null),
    db.from("products").select("id,name,sku,material_category").then((result) => result.data ?? []).then((rows) => rows, () => []),
  ]);
  const firstCampaignRates = await (async () => {
    const campaign = campaigns?.items.find((item) => item.status === "ACTIVE") ?? campaigns?.items[0] ?? null;
    if (!campaign) return null;
    return listRates(db, campaign.campaign_id, { limit: 50 }).catch(() => null);
  })();

  const productNames = new Map(products.map((product) => [product.id, product.name]));
  const funded = (campaigns?.items ?? []).reduce((sum, campaign) => sum + campaign.funded_rp, 0);
  const available = (campaigns?.items ?? []).reduce((sum, campaign) => sum + campaign.available_rp, 0);
  const committed = (campaigns?.items ?? []).reduce((sum, campaign) => sum + campaign.committed_rp, 0);
  const programCost = metrics?.program_cost_rp ?? 0;
  const collected = metrics?.collected_units ?? 0;
  const perUnit = collected > 0 ? Math.round(programCost / collected) : null;
  const usedShare = funded > 0 ? Math.min(100, Math.round((programCost / funded) * 100)) : 0;

  const latestRates = new Map<string, { version: number; points_award: number; consumer_cost_rp: number }>();
  for (const rate of firstCampaignRates?.items ?? []) {
    const existing = latestRates.get(rate.product_id);
    if (!existing || rate.version > existing.version) {
      latestRates.set(rate.product_id, { version: rate.version, points_award: rate.points_award, consumer_cost_rp: rate.consumer_cost_rp });
    }
  }

  return <div className="brand-home">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="grid max-w-2xl gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="demo">Insentif sirkular · simulasi</Badge>
          <span className="ui-chip">{viewer.memberships.find((membership) => membership.role === "BRAND")?.orgName ?? "Brand Demo"}</span>
        </div>
        <h1>Alokasi & <span className="green-text">Insentif Kemasan</span></h1>
        <p className="ui-muted">Kelola anggaran insentif sirkular dan pantau penyaluran biaya program dari ledger demo — bukan dividen tunai.</p>
      </div>
      <div className="ui-card grid gap-1 !py-4">
        <p className="text-xs font-semibold tracking-[.12em] text-[var(--color-muted)] uppercase">Sisa Dana Aktif</p>
        <p className="font-heading text-2xl font-extrabold tabular-nums text-[var(--color-brand)]">{campaigns ? rupiah(available) : "—"}</p>
      </div>
    </header>

    <section className="brand-stats-3" aria-label="Ringkasan anggaran">
      <div className="ui-card metric-card grid gap-3">
        <div className="flex items-start justify-between gap-2">
          <p className="font-heading text-sm font-bold">Total Dana Dialokasikan</p>
          <Badge tone="neutral">ANGGARAN</Badge>
        </div>
        <p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{campaigns ? rupiah(funded) : <span className="ui-skeleton !my-0 !w-40" aria-hidden="true" />}</p>
        <p className="ui-field-hint flex items-center gap-1.5"><Icon name="doc" size={14} /> Seluruh kampanye · {rangeLabel(periods.current.from, periods.current.to)}</p>
        <span className="metric-strip metric-strip-brand" aria-hidden="true" />
      </div>
      <div className="ui-card metric-card grid gap-3">
        <div className="flex items-start justify-between gap-2">
          <p className="font-heading text-sm font-bold">Biaya Program Tersalurkan</p>
          <Badge tone="demo">TERSALURKAN</Badge>
        </div>
        <p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{metrics ? rupiah(programCost) : <span className="ui-skeleton !my-0 !w-40" aria-hidden="true" />}</p>
        <p className="ui-field-hint flex items-center gap-1.5"><Icon name="coins" size={14} /> {funded > 0 ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format((programCost / funded) * 100)}% dari total anggaran` : "Belum ada anggaran"}</p>
        <span className="metric-strip metric-strip-gold" aria-hidden="true" />
      </div>
      <div className="ui-card metric-card grid gap-3">
        <div className="flex items-start justify-between gap-2">
          <p className="font-heading text-sm font-bold">Insentif per Kemasan</p>
          <Badge tone="success">RATA-RATA</Badge>
        </div>
        <p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{perUnit !== null ? rupiah(perUnit) : "—"}</p>
        <p className="ui-field-hint flex items-center gap-1.5"><Icon name="check" size={14} /> {units(collected)} klaim terverifikasi mitra</p>
        <span className="metric-strip metric-strip-brand" aria-hidden="true" />
      </div>
    </section>

    <div className="brand-columns">
      <section className="ui-card grid gap-4" aria-label="Riwayat alokasi dan penyaluran">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <h2 className="text-lg">Riwayat Alokasi & Penyaluran</h2>
            <p className="ui-field-hint">Log mutasi dana insentif dari ledger demo kampanye Anda ({rangeLabel(periods.current.from, periods.current.to)}).</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((filter) => {
            const href = filter.event ? `/brand/ledger?event=${filter.event}` : "/brand/ledger";
            const current = active?.label === filter.label || (!active && !filter.event);
            return <Link key={filter.label} href={href} aria-current={current ? "true" : undefined}
              className={`ui-button min-h-9 ${current ? "ui-button-primary" : "ui-button-secondary"}`}>{filter.label}</Link>;
          })}
        </div>
        {ledger === null ? <div className="ui-state" role="alert">
          <p className="ui-state-title">Data belum dapat dimuat</p>
          <p className="ui-muted">Coba muat ulang halaman atau periksa kembali akses brand Anda.</p>
        </div> : ledger.items.length === 0 ? <div className="ui-state">
          <p className="ui-state-title">Belum ada mutasi{active ? ` berkategori ${active.label.toLowerCase()}` : ""}</p>
          <p className="ui-muted">Mutasi muncul otomatis dari pendanaan demo dan penerimaan fisik mitra.</p>
        </div> : <ul className="grid gap-2">
          {ledger.items.map((entry) => {
            const meta = EVENT_META[entry.event_type];
            return <li key={entry.id} className="flex flex-wrap items-center gap-3 rounded-[var(--radius-control)] border border-[var(--color-border)] p-3">
              <span className={`grid size-10 flex-none place-items-center rounded-[var(--radius-control)] ${rowTone(meta.tone)}`} aria-hidden="true"><Icon name={meta.icon} size={17} /></span>
              <div className="grid min-w-0 flex-1 gap-0.5">
                <p className="font-heading text-sm font-bold">{meta.label}</p>
                <p className="ui-field-hint">{dateTimeLabel(entry.created_at)} WIB{entry.claim_id ? ` · klaim #${entry.claim_id.slice(0, 8)}` : ""}{entry.campaign_id ? " · kampanye demo" : ""}</p>
              </div>
              <div className="flex flex-none flex-col items-end gap-1">
                <p className={`font-heading text-sm font-extrabold tabular-nums ${entry.event_type === "DEMO_FUNDING" || entry.event_type === "PROCESSOR_RESERVE_RELEASE" ? "text-[var(--color-brand)]" : ""}`}>{signedAmount(entry.event_type, entry.direction, entry.amount_rp)}</p>
                <Badge tone={entry.event_type === "DEMO_FUNDING" ? "success" : "neutral"}>{entry.event_type === "DEMO_FUNDING" ? "Masuk" : "Tercatat"}</Badge>
              </div>
            </li>;
          })}
        </ul>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
          <p className="ui-field-hint">{ledger ? `${ledger.items.length} mutasi pada halaman ini · append-only ledger demo` : "Ledger tidak tersedia"}</p>
          <div className="ui-actions">
            {ledger?.next_cursor ? <Link className="ui-button ui-button-secondary" href={`/brand/ledger?${new URLSearchParams({ ...(active?.event ? { event: active.event } : {}), cursor: ledger.next_cursor }).toString()}`}>Berikutnya</Link> : null}
            {cursor ? <Link className="ui-button ui-button-ghost" href={active?.event ? `/brand/ledger?event=${active.event}` : "/brand/ledger"}>Kembali ke awal</Link> : null}
          </div>
        </div>
      </section>

      <section className="ui-card grid content-start gap-4" aria-label="Kontrol anggaran">
        <div className="grid gap-1">
          <h2 className="text-lg">Kontrol Anggaran & Tarif</h2>
          <p className="ui-field-hint">Pemakaian plafon dana dan tarif insentif per produk kemasan.</p>
        </div>
        <div className="grid gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-heading text-lg font-extrabold text-[var(--color-brand)]">{usedShare}% Terpakai</p>
            <p className="ui-field-hint">{campaigns ? `${rupiah(available)} Tersisa` : "—"}</p>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-border)]" role="presentation">
            <div className="h-full rounded-full bg-[linear-gradient(90deg,var(--color-brand),var(--color-accent-end))]" style={{ width: `${usedShare}%` }} />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="grid gap-0.5 rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] p-3 text-center">
              <p className="ui-field-hint">Alokasi Total</p>
              <p className="font-heading text-sm font-bold tabular-nums">{campaigns ? `Rp${compact(funded)}` : "—"}</p>
            </div>
            <div className="grid gap-0.5 rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] p-3 text-center">
              <p className="ui-field-hint">Tersalurkan</p>
              <p className="font-heading text-sm font-bold tabular-nums">{metrics ? `Rp${compact(programCost)}` : "—"}</p>
            </div>
            <div className="grid gap-0.5 rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] p-3 text-center">
              <p className="ui-field-hint">Tertahan</p>
              <p className="font-heading text-sm font-bold tabular-nums">{campaigns ? `Rp${compact(committed)}` : "—"}</p>
            </div>
          </div>
        </div>
        <div className="grid gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-heading text-sm font-bold">Tarif Insentif Kemasan Aktif</p>
            <Badge tone="neutral">Versi terkini</Badge>
          </div>
          {firstCampaignRates === null ? <p className="ui-field-hint">Tarif belum dapat dimuat.</p> : latestRates.size === 0 ? <p className="ui-field-hint">Belum ada tarif pada kampanye ini.</p> : <ul className="grid gap-2">
            {[...latestRates.entries()].map(([productId, rate]) => <li key={productId} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] bg-[var(--color-surface)] p-3">
              <p className="min-w-0 flex-1 text-sm font-semibold">{productNames.get(productId) ?? `Produk ${productId.slice(0, 8)}`}</p>
              <Badge tone="demo">+{rate.points_award} Poin (≈{rupiah(rate.consumer_cost_rp)})</Badge>
            </li>)}
          </ul>}
        </div>
        <TopUpModal campaigns={(campaigns?.items ?? []).map((campaign) => ({
          id: campaign.campaign_id, name: campaign.name, status: campaign.status,
          funded_rp: campaign.funded_rp, committed_rp: campaign.committed_rp, available_rp: campaign.available_rp,
        }))} />
        <a href={`/api/v1/brand/reports.csv?from=${periods.current.from}&to=${periods.current.to}`} download className="ui-button ui-button-secondary ui-full-width"><Icon name="doc" size={16} /> Ekspor Laporan (.CSV)</a>
        <p className="ui-field-hint">Nilai rupiah adalah alokasi demo di ledger append-only — bukan pencairan tunai; laporan CSV memakai periode yang sama dengan kartu di atas.</p>
      </section>
    </div>
  </div>;
}

export const instant = false;
