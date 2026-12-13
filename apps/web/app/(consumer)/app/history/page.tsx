import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { countConsumerClaims, getWalletSummary, listHistoryClaims, MATERIAL_LABELS } from "@/lib/wallet/service";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import { Badge } from "@/components/ui/card";
import { CLAIM_LABELS, type ClaimStatus } from "@/lib/ui/status";

export const metadata: Metadata = {
  title: "Riwayat & Jejak Kemasan",
};

const FILTERS: Array<{ label: string; status?: ClaimStatus }> = [
  { label: "Semua Aktivitas" },
  { label: "Menunggu", status: "AWAITING_CONFIRMATION" },
  { label: "Perlu Tinjauan", status: "REVIEW_REQUIRED" },
  { label: "Siap Setoran", status: "READY_FOR_DROPOFF" },
  { label: "Diterima", status: "COLLECTED" },
  { label: "Ditolak", status: "REJECTED" },
];

const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date(value));

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ status?: string; cursor?: string }> }) {
  const viewer = await requireRole(["CONSUMER"]);
  if (!viewer) return <AccessDenied />;
  const params = await searchParams;
  const active = FILTERS.find((filter) => filter.status === params.status);
  const db = await createSupabaseServerClient();

  // The cursor is opaque base64url {created_at,id}; decode defensively before passing to the service.
  let cursor: { created_at: string; id: string } | undefined;
  if (params.cursor) {
    try {
      const parsed = JSON.parse(Buffer.from(params.cursor, "base64url").toString("utf8")) as { created_at?: unknown; id?: unknown };
      if (typeof parsed.created_at === "string" && typeof parsed.id === "string") cursor = { created_at: parsed.created_at, id: parsed.id };
    } catch { cursor = undefined; }
  }

  const [wallet, page, collectedCount] = await Promise.all([
    getWalletSummary(db, viewer.userId).catch(() => null),
    listHistoryClaims(db, viewer.userId, { limit: 10, ...(active?.status ? { status: active.status } : {}), ...(cursor ? { cursor } : {}) }).catch(() => ({ items: [], next_cursor: null })),
    countConsumerClaims(db, viewer.userId, ["COLLECTED", "IN_TRANSIT", "RECEIVED_BY_PROCESSOR", "PROCESSING_COMPLETED", "RECOVERED", "NOT_RECOVERED"]).catch(() => null),
  ]);
  const link = (cursor: string) => {
    const search = new URLSearchParams();
    if (active?.status) search.set("status", active.status);
    search.set("cursor", cursor);
    return `/app/history?${search.toString()}`;
  };

  return <div className="consumer-home">
    <section className="consumer-hero grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone="demo">Log sirkular demo</Badge>
        {wallet ? <span className="ui-badge ui-tone-success">{collectedCount ?? 0} kemasan diterima · {new Intl.NumberFormat("id-ID").format(wallet.final_points)} poin final</span> : null}
      </div>
      <div className="grid max-w-2xl gap-3">
        <h1 className="text-[clamp(1.5rem,3vw,2rem)] tracking-[-.03em] text-[var(--color-on-dark)]">Riwayat & Jejak Kemasan</h1>
        <p className="text-[var(--color-muted-on-dark)]">Pantau status pindaian, tinjauan, dan penerimaan fisik Anda. Poin final dan alokasi insentif demo tercatat dari ledger setelah mitra memverifikasi setoran.</p>
      </div>
    </section>

    <section className="consumer-grid" aria-label="Ringkasan riwayat">
      <div className="ui-card grid content-start gap-1">
        <p className="text-xs font-semibold tracking-[.12em] text-[var(--color-muted)] uppercase">Poin final</p>
        <p className="font-heading text-3xl font-bold tabular-nums">{wallet ? new Intl.NumberFormat("id-ID").format(wallet.final_points) : <span className="ui-skeleton !my-0 !w-28" aria-hidden="true" />}</p>
        <p className="ui-field-hint">dari ledger demo akun Anda</p>
      </div>
      <div className="ui-card grid content-start gap-1">
        <p className="text-xs font-semibold tracking-[.12em] text-[var(--color-muted)] uppercase">Poin tertunda</p>
        <p className="font-heading text-3xl font-bold tabular-nums">{wallet ? new Intl.NumberFormat("id-ID").format(wallet.pending_points) : <span className="ui-skeleton !my-0 !w-28" aria-hidden="true" />}</p>
        <p className="ui-field-hint">klaim siap setoran · belum final</p>
      </div>
      <div className="ui-card grid content-start gap-1">
        <p className="text-xs font-semibold tracking-[.12em] text-[var(--color-muted)] uppercase">Kemasan diterima</p>
        <p className="font-heading text-3xl font-bold tabular-nums">{collectedCount ?? "—"}</p>
        <p className="ui-field-hint">seluruh masa akun, bukan hanya halaman ini</p>
      </div>
      <div className="ui-card grid content-start gap-1">
        <p className="text-xs font-semibold tracking-[.12em] text-[var(--color-muted)] uppercase">Alokasi program</p>
        <p className="font-heading text-3xl font-bold tabular-nums">{wallet ? new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(wallet.program_cost_rp) : <span className="ui-skeleton !my-0 !w-32" aria-hidden="true" />}</p>
        <p className="ui-field-hint">simulasi biaya program · bukan pencairan tunai</p>
      </div>
    </section>

    <div className="flex flex-wrap gap-2" role="navigation" aria-label="Filter status">
      {FILTERS.map((filter) => {
        const href = filter.status ? `/app/history?status=${filter.status}` : "/app/history";
        const current = active?.label === filter.label || (!active && !filter.status);
        return <Link key={filter.label} href={href} aria-current={current ? "true" : undefined}
          className={`ui-button min-h-9 ${current ? "ui-button-primary" : "ui-button-secondary"}`}>{filter.label}</Link>;
      })}
    </div>

    <div className="ui-card grid gap-4">
      <h2 className="text-base">Aktivitas Terakhir</h2>
      {page.items.length === 0 ? <div className="ui-state">
        <p className="ui-state-title">Belum ada catatan{active ? ` berstatus ${active.label.toLowerCase()}` : ""}</p>
        <p className="ui-muted">Mulai dengan memindai kemasan kosmetik pertama Anda.</p>
        <Link href="/app/scan" className="ui-button ui-button-primary w-fit"><Icon name="scan" size={16} /> Pindai sekarang</Link>
      </div> : <ul className="grid gap-3">
        {page.items.map((claim) => <li key={claim.id}>
          <Link href={`/app/scan/${claim.id}`} className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4 hover:border-[var(--color-brand)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-heading text-sm font-bold">#{claim.id.slice(0, 8)}</span>
              <StatusChip status={claim.status} />
            </div>
            <p className="text-sm">{claim.product ? `${claim.product.name} (${MATERIAL_LABELS[claim.product.material_category as keyof typeof MATERIAL_LABELS]})` : "Produk belum teridentifikasi"}</p>
            <p className="ui-field-hint">
              {dateLabel(claim.created_at)} WIB
              {claim.point_name ? ` · ${claim.point_name}` : ""}
              {CLAIM_LABELS[claim.status].tone === "success" ? " · poin final" : null}
            </p>
          </Link>
        </li>)}
      </ul>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="ui-field-hint">{page.items.length} klaim pada halaman ini · data demo akun Anda sendiri</p>
        <div className="ui-actions">
          {page.next_cursor ? <Link href={link(page.next_cursor)} className="ui-button ui-button-secondary">Sebelumnya</Link> : null}
          {cursor ? <Link href={active?.status ? `/app/history?status=${active.status}` : "/app/history"} className="ui-button ui-button-ghost">Kembali ke awal</Link> : null}
        </div>
      </div>
    </div>
  </div>;
}

export const instant = false;
