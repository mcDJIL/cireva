import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listPartnerLedger, partnerLedgerQuery, sumEarned } from "@/lib/partner/service";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { wib, rupiah } from "@/components/partner/labels";

export const metadata: Metadata = { title: "Alokasi Insentif" };

const FILTERS: Array<{ label: string; event?: "PARTNER_FEE_EARNED" | "PROCESSOR_FEE_EARNED" }> = [
  { label: "Semua Insentif" },
  { label: "Komisi Pengumpulan", event: "PARTNER_FEE_EARNED" },
  { label: "Insentif Pengolahan", event: "PROCESSOR_FEE_EARNED" },
];
const EVENT_LABEL: Record<string, string> = { PARTNER_FEE_EARNED: "Komisi pengumpulan", PROCESSOR_FEE_EARNED: "Insentif pengolahan" };

export default async function InsentifPage({ searchParams }: { searchParams: Promise<{ event?: string; cursor?: string }> }) {
  const viewer = await requireRole(["PARTNER"]);
  if (!viewer) return <AccessDenied />;
  const params = await searchParams;
  const active = FILTERS.find((filter) => filter.event === params.event);
  const db = await createSupabaseServerClient();
  const orgIds = [...new Set(viewer.memberships.filter((membership) => membership.role === "PARTNER").map((membership) => membership.orgId))];

  let cursor: { created_at: string; id: string } | undefined;
  if (params.cursor) {
    try {
      const parsed = JSON.parse(Buffer.from(params.cursor, "base64url").toString("utf8")) as { created_at?: unknown; id?: unknown };
      if (typeof parsed.created_at === "string" && typeof parsed.id === "string") cursor = { created_at: parsed.created_at, id: parsed.id };
    } catch { cursor = undefined; }
  }
  const cursorParam = cursor ? Buffer.from(JSON.stringify(cursor)).toString("base64url") : undefined;

  const [page, totalsPage] = await Promise.all([
    listPartnerLedger(db, orgIds, partnerLedgerQuery.parse({ limit: 12, ...(active?.event ? { event_type: active.event } : {}), ...(cursorParam ? { cursor: cursorParam } : {}) })).catch(() => null),
    listPartnerLedger(db, orgIds, partnerLedgerQuery.parse({ limit: 100 })).catch(() => null),
  ]);

  const totals = totalsPage ? sumEarned(totalsPage.items, orgIds) : null;

  return <div className="brand-home">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="grid max-w-2xl gap-2">
        <div className="flex flex-wrap gap-2"><Badge tone="demo">Insentif sirkular · simulasi</Badge><Badge tone="neutral">{orgIds.length} organisasi</Badge></div>
        <h1>Alokasi <span className="green-text">Insentif Mitra</span></h1>
        <p className="ui-muted">Komisi pengumpulan dan insentif pengolahan tercatat dari ledger demo. Nilai adalah hak insentif tersimulasi — bukan pencairan tunai atau pembayaran nyata.</p>
      </div>
      <div className="ui-card grid gap-1 !py-4">
        <p className="text-xs font-semibold tracking-[.12em] text-[var(--color-muted)] uppercase">Total Insentif Tercatat</p>
        <p className="font-heading text-2xl font-extrabold tabular-nums text-[var(--color-brand)]">{totals ? rupiah(totals.total) : "—"}</p>
      </div>
    </header>

    <section className="brand-stats-3" aria-label="Ringkasan insentif">
      <div className="ui-card metric-card grid gap-3">
        <div className="flex items-start justify-between gap-2"><p className="font-heading text-sm font-bold">Komisi Pengumpulan</p><Badge tone="success">EARNED</Badge></div>
        <p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{totals ? rupiah(totals.partnerFee) : <span className="ui-skeleton !my-0 !w-32" aria-hidden="true" />}</p>
        <p className="ui-field-hint">Dari penerimaan fisik yang Anda verifikasi</p>
        <span className="metric-strip metric-strip-brand" aria-hidden="true" />
      </div>
      <div className="ui-card metric-card grid gap-3">
        <div className="flex items-start justify-between gap-2"><p className="font-heading text-sm font-bold">Insentif Pengolahan</p><Badge tone="demo">RECOVERY</Badge></div>
        <p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{totals ? rupiah(totals.processorEarned) : <span className="ui-skeleton !my-0 !w-32" aria-hidden="true" />}</p>
        <p className="ui-field-hint">Proporsional berat pulih / diterima per batch</p>
        <span className="metric-strip metric-strip-gold" aria-hidden="true" />
      </div>
      <div className="ui-card metric-card grid gap-3">
        <div className="flex items-start justify-between gap-2"><p className="font-heading text-sm font-bold">Total Hak Insentif</p><Badge tone="neutral">SIMULASI</Badge></div>
        <p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{totals ? rupiah(totals.total) : <span className="ui-skeleton !my-0 !w-32" aria-hidden="true" />}</p>
        <p className="ui-field-hint">Ledger append-only · tanpa penarikan tunai</p>
        <span className="metric-strip metric-strip-mix" aria-hidden="true" />
      </div>
    </section>

    <section className="ui-card grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h2 className="text-lg">Riwayat Insentif</h2>
          <p className="ui-field-hint">Mutasi komisi dan insentif pengolahan organisasi mitra Anda. Angka demo, bukan pembayaran.</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2" role="navigation" aria-label="Filter insentif">
        {FILTERS.map((filter) => {
          const href = filter.event ? `/partner/insentif?event=${filter.event}` : "/partner/insentif";
          const current = active?.label === filter.label || (!active && !filter.event);
          return <Link key={filter.label} href={href} aria-current={current ? "true" : undefined} className={`ui-button min-h-9 ${current ? "ui-button-primary" : "ui-button-secondary"}`}>{filter.label}</Link>;
        })}
      </div>
      {page === null ? <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman atau periksa akses mitra Anda.</p></div>
      : page.items.length === 0 ? <div className="ui-state"><p className="ui-state-title">Belum ada insentif{active ? ` ${active.label.toLowerCase()}` : ""}</p><p className="ui-muted">Insentif muncul dari penerimaan fisik dan hasil pemulihan batch.</p></div>
      : <ul className="grid gap-2">
        {page.items.map((entry) => <li key={entry.id} className="flex flex-wrap items-center gap-3 rounded-[var(--radius-control)] border border-[var(--color-border)] p-3">
          <span className={`grid size-10 flex-none place-items-center rounded-[var(--radius-control)] ${entry.event_type === "PROCESSOR_FEE_EARNED" ? "bg-[var(--color-warning-bg)] text-[var(--color-warning)]" : "bg-[var(--color-success-bg)] text-[var(--color-brand)]"}`} aria-hidden="true"><Icon name={entry.event_type === "PROCESSOR_FEE_EARNED" ? "recycle" : "user"} size={17} /></span>
          <div className="grid min-w-0 flex-1 gap-0.5">
            <p className="font-heading text-sm font-bold">{EVENT_LABEL[entry.event_type]}</p>
            <p className="ui-field-hint">{wib(entry.created_at)} WIB{entry.claim_id ? ` · klaim #${entry.claim_id.slice(0, 8)}` : ""}</p>
          </div>
          <p className="font-heading text-sm font-extrabold tabular-nums text-[var(--color-brand)]">+{rupiah(entry.amount_rp)}</p>
        </li>)}
      </ul>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
        <p className="ui-field-hint">{page ? `${page.items.length} mutasi pada halaman ini · ledger demo append-only` : "Ledger tidak tersedia"}</p>
        <div className="ui-actions">
          {page?.next_cursor ? <Link className="ui-button ui-button-secondary" href={`/partner/insentif?${new URLSearchParams({ ...(active?.event ? { event: active.event } : {}), cursor: page.next_cursor }).toString()}`}>Berikutnya</Link> : null}
          {cursor ? <Link className="ui-button ui-button-ghost" href={active?.event ? `/partner/insentif?event=${active.event}` : "/partner/insentif"}>Kembali ke awal</Link> : null}
        </div>
      </div>
    </section>
  </div>;
}

export const instant = false;