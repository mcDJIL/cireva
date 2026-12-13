import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listClaims } from "@/lib/claims/service";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import type { ClaimStatus } from "@/lib/ui/status";

export const metadata: Metadata = {
  title: "Riwayat Klaim",
};

const FILTERS: Array<{ label: string; status?: ClaimStatus }> = [
  { label: "Semua Aktivitas" },
  { label: "Menunggu", status: "AWAITING_CONFIRMATION" },
  { label: "Perlu Tinjauan", status: "REVIEW_REQUIRED" },
  { label: "Siap Setoran", status: "READY_FOR_DROPOFF" },
  { label: "Diterima", status: "COLLECTED" },
  { label: "Kedaluwarsa", status: "EXPIRED" },
  { label: "Ditolak", status: "REJECTED" },
];

const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));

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
  const page = await listClaims(db, viewer.userId, { limit: 10, ...(active?.status ? { status: active.status } : {}), ...(cursor ? { cursor } : {}) }).catch(() => ({ items: [], next_cursor: null }));
  const query = (cursor: string) => {
    const search = new URLSearchParams();
    if (active?.status) search.set("status", active.status);
    search.set("cursor", cursor);
    return `/app/history?${search.toString()}`;
  };

  return <div className="role-home">
    <header className="role-home-header">
      <p>Akun konsumen · demo</p>
      <h1>Riwayat & Jejak Kemasan</h1>
      <p className="ui-muted">Pantau status pindaian, tinjauan, dan penerimaan fisik. Poin dan alokasi muncul dari ledger demo setelah mitra memverifikasi.</p>
    </header>

    <div className="flex flex-wrap gap-2">
      {FILTERS.map((filter) => {
        const href = filter.status ? `/app/history?status=${filter.status}` : "/app/history";
        return <Link key={filter.label} href={href} aria-current={active?.label === filter.label || (!active && !filter.status) ? "true" : undefined}
          className={`ui-button min-h-9 ${active?.label === filter.label || (!active && !filter.status) ? "ui-button-primary" : "ui-button-secondary"}`}>{filter.label}</Link>;
      })}
    </div>

    <div className="ui-card grid gap-4">
      <h2 className="text-base">Aktivitas Terakhir</h2>
      {page.items.length === 0 ? <div className="ui-state">
        <p className="ui-state-title">Belum ada catatan</p>
        <p className="ui-muted">Mulai dengan memindai kemasan kosmetik pertama Anda.</p>
        <Link href="/app/scan" className="ui-button ui-button-primary w-fit"><Icon name="scan" size={16} /> Pindai sekarang</Link>
      </div> : <ul className="grid gap-3">
        {page.items.map((claim) => <li key={claim.id}>
          <Link href={`/app/scan/${claim.id}`} className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4 hover:border-[var(--color-brand)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-heading text-sm font-bold">#{claim.id.slice(0, 8)}</span>
              <StatusChip status={claim.status} />
            </div>
            <p className="ui-field-hint">Dibuat {dateLabel(claim.created_at)} WIB · diperbarui {dateLabel(claim.updated_at)} WIB</p>
          </Link>
        </li>)}
      </ul>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="ui-field-hint">{page.items.length} klaim pada halaman ini · data demo akun Anda sendiri</p>
        {page.next_cursor ? <Link href={query(page.next_cursor)} className="ui-button ui-button-secondary">Berikutnya</Link> : null}
        {params.cursor ? <Link href={active?.status ? `/app/history?status=${active.status}` : "/app/history"} className="ui-button ui-button-ghost">Kembali ke awal</Link> : null}
      </div>
    </div>
  </div>;
}

export const instant = false;
