import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { adminClaimQuery, listAdminClaims, summarizeClaims } from "@/lib/admin/service";
import { Badge } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import { CLAIM_LABELS, type ClaimStatus } from "@/lib/ui/status";
import { decisionLabel } from "@/components/admin/labels";

export const metadata: Metadata = { title: "Monitoring Klaim" };

const wib = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));

const FILTERS: Array<{ label: string; status?: ClaimStatus }> = [
  { label: "Semua" },
  { label: "Perlu Tinjauan", status: "REVIEW_REQUIRED" },
  { label: "Siap Setor", status: "READY_FOR_DROPOFF" },
  { label: "Diterima", status: "COLLECTED" },
  { label: "Ditolak", status: "REJECTED" },
];

export default async function ClaimsMonitorPage({ searchParams }: { searchParams: Promise<{ status?: string; cursor?: string }> }) {
  const viewer = await requireRole(["ADMIN"]);
  if (!viewer) return <AccessDenied />;
  const params = await searchParams;
  const active = FILTERS.find((filter) => filter.status === params.status);
  const db = await createSupabaseServerClient();

  let cursor: { created_at: string; id: string } | undefined;
  if (params.cursor) {
    try {
      const parsed = JSON.parse(Buffer.from(params.cursor, "base64url").toString("utf8")) as { created_at?: unknown; id?: unknown };
      if (typeof parsed.created_at === "string" && typeof parsed.id === "string") cursor = { created_at: parsed.created_at, id: parsed.id };
    } catch { cursor = undefined; }
  }
  const cursorParam = cursor ? Buffer.from(JSON.stringify(cursor)).toString("base64url") : undefined;

  const [page, all] = await Promise.all([
    listAdminClaims(db, adminClaimQuery.parse({ limit: 20, ...(active?.status ? { status: active.status } : {}), ...(cursorParam ? { cursor: cursorParam } : {}) })).catch(() => null),
    listAdminClaims(db, adminClaimQuery.parse({ limit: 100 })).catch(() => null),
  ]);
  const summary = summarizeClaims(all?.items ?? []);
  const link = (next: string) => `/admin/claims?${new URLSearchParams({ ...(active?.status ? { status: active.status } : {}), cursor: next }).toString()}`;

  return <div className="brand-home">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="grid max-w-2xl gap-2">
        <div className="flex flex-wrap gap-2"><Badge tone="demo">Monitoring · data demo</Badge><Badge tone="neutral">Tanpa identitas konsumen</Badge></div>
        <h1>Monitoring <span className="green-text">Klaim</span></h1>
        <p className="ui-muted">Pantau status klaim lintas alur: pindai, tinjauan, siap setor, penerimaan mitra, hingga pengolahan. Tanpa data pribadi konsumen atau token QR.</p>
      </div>
      <div className="ui-card flex flex-wrap items-center gap-2 !py-3"><span className="size-2.5 rounded-full bg-[var(--color-brand)]" aria-hidden="true" /><p className="font-heading text-sm font-bold">{summary.total} klaim terpantau</p></div>
    </header>

    <section className="brand-stats" aria-label="Ringkasan klaim">
      {[
        { label: "Perlu Tinjauan", value: summary.awaitingReview, chip: "REVIEW", tone: "warning" as const, strip: "metric-strip-gold" },
        { label: "Siap Setor", value: summary.ready, chip: "READY", tone: "neutral" as const, strip: "metric-strip-mix" },
        { label: "Diterima & Lanjut", value: summary.collected, chip: "COLLECTED", tone: "success" as const, strip: "metric-strip-brand" },
        { label: "Total Terpantau", value: summary.total, chip: "TOTAL", tone: "neutral" as const, strip: "metric-strip-brand" },
      ].map((card) => <div key={card.label} className="ui-card metric-card grid content-between gap-3">
        <div className="flex items-start justify-between gap-2"><p className="font-heading text-sm font-bold">{card.label}</p><Badge tone={card.tone}>{card.chip}</Badge></div>
        <p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{card.value}</p>
        <p className="ui-field-hint">Dari 100 klaim terbaru yang dapat dibaca</p>
        <span className={`metric-strip ${card.strip}`} aria-hidden="true" />
      </div>)}
    </section>

    <section className="ui-card grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1"><h2 className="text-lg">Daftar Klaim</h2><p className="ui-field-hint">Urut terbaru. Klik filter status untuk mempersempit.</p></div>
        <div className="flex flex-wrap gap-2" role="navigation" aria-label="Filter status klaim">
          {FILTERS.map((filter) => {
            const href = filter.status ? `/admin/claims?status=${filter.status}` : "/admin/claims";
            const current = active?.label === filter.label || (!active && !filter.status);
            return <Link key={filter.label} href={href} aria-current={current ? "true" : undefined} className={`ui-button min-h-9 ${current ? "ui-button-primary" : "ui-button-secondary"}`}>{filter.label}</Link>;
          })}
        </div>
      </div>

      {page === null ? <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman atau periksa akses staf ADMIN.</p></div>
      : page.items.length === 0 ? <div className="ui-state"><p className="ui-state-title">Tidak ada klaim{active ? ` berstatus ${CLAIM_LABELS[active.status!].label.toLowerCase()}` : ""}</p><p className="ui-muted">Klaim muncul saat konsumen memindai kemasan.</p></div>
      : <div className="ui-table-region">
        <table className="ui-table">
          <caption>Klaim lintas alur (redacted)</caption>
          <thead><tr><th scope="col">Klaim</th><th scope="col">Status</th><th scope="col">Produk</th><th scope="col">Pengenalan</th><th scope="col">Dibuat</th></tr></thead>
          <tbody>{page.items.map((row) => <tr key={row.claim_id}>
            <td><span className="font-heading font-semibold">#{row.claim_id.slice(0, 8)}</span><span className="ui-field-hint block">{row.point_name ?? "Titik tidak tersedia"}</span></td>
            <td><StatusChip status={row.status} /></td>
            <td>{row.product_name ? <span><span className="font-semibold">{row.product_name}</span><span className="ui-field-hint block">{row.sku} · {row.brand_name}</span></span> : <span className="ui-field-hint">Belum ditentukan</span>}</td>
            <td><span className="ui-field-hint">{row.vision_count > 0 ? `${decisionLabel(row.latest_decision)} · ${row.vision_count} hasil` : "Belum diproses"}{row.verified ? ` · ${row.verification_result === "ACCEPTED" ? "diterima fisik" : "ditolak fisik"}` : ""}</span></td>
            <td><span className="ui-field-hint">{wib(row.created_at)} WIB</span></td>
          </tr>)}</tbody>
        </table>
      </div>}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
        <p className="ui-field-hint">{page ? `${page.items.length} klaim pada halaman ini` : "Data tidak tersedia"}</p>
        <div className="ui-actions">
          {page?.next_cursor ? <Link className="ui-button ui-button-secondary" href={link(page.next_cursor)}>Berikutnya</Link> : null}
          {cursor ? <Link className="ui-button ui-button-ghost" href={active?.status ? `/admin/claims?status=${active.status}` : "/admin/claims"}>Kembali ke awal</Link> : null}
        </div>
      </div>
      <p className="ui-field-hint flex items-start gap-2"><Icon name="shield" size={15} className="mt-0.5 flex-none text-[var(--color-brand)]" /> Tampilan memakai ID klaim, status, dan produk katalog; identitas konsumen, isi foto, dan token QR tidak ditampilkan.</p>
    </section>
  </div>;
}

export const instant = false;