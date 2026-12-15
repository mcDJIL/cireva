import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { countConsumerClaims, getWalletSummary, listHistoryClaims, MATERIAL_LABELS } from "@/lib/wallet/service";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import { CLAIM_LABELS, type ClaimStatus } from "@/lib/ui/status";
import { DeepBanner, EmptyState, IconTile, Panel, StatCard } from "@/components/consumer/ui";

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
const number = (value: number) => new Intl.NumberFormat("id-ID").format(value);
const rupiah = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const materialLabel = (value: string) => MATERIAL_LABELS[value as keyof typeof MATERIAL_LABELS] ?? value;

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

  const [wallet, page, collectedCount, totalCount] = await Promise.all([
    getWalletSummary(db, viewer.userId).catch(() => null),
    listHistoryClaims(db, viewer.userId, { limit: 10, ...(active?.status ? { status: active.status } : {}), ...(cursor ? { cursor } : {}) }).catch(() => ({ items: [], next_cursor: null })),
    countConsumerClaims(db, viewer.userId, ["COLLECTED", "IN_TRANSIT", "RECEIVED_BY_PROCESSOR", "PROCESSING_COMPLETED", "RECOVERED", "NOT_RECOVERED"]).catch(() => null),
    countConsumerClaims(db, viewer.userId).catch(() => null),
  ]);
  const link = (cursorValue: string) => {
    const search = new URLSearchParams();
    if (active?.status) search.set("status", active.status);
    search.set("cursor", cursorValue);
    return `/app/history?${search.toString()}`;
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl min-w-0 grid-cols-1 gap-5 sm:gap-6">
      <DeepBanner
        eyebrow="Log sirkular & mutasi poin"
        title={<>Riwayat &amp; <span className="text-[#85f8c4]">Jejak Kemasan</span></>}
        description="Pantau seluruh riwayat pindaian dan status klaim akun Anda. Poin final dan alokasi insentif demo tercatat dari ledger setelah mitra memverifikasi setoran."
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.6875rem] font-semibold text-[#e6fff2] backdrop-blur">
            <Icon name="recycle" size={14} className="text-[#85f8c4]" /> {collectedCount ?? "—"} kemasan diterima
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.6875rem] font-semibold text-[#e6fff2] backdrop-blur">
            <Icon name="coins" size={14} className="text-[#fbbf24]" /> {wallet ? `${number(wallet.final_points)} poin final` : "Saldo memuat…"}
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-[#fbbf2455] bg-[#fbbf241f] px-3 py-1 text-[0.6875rem] font-semibold text-[#fde68a] backdrop-blur">
            Insentif simulasi · bukan pencairan
          </span>
        </div>
      </DeepBanner>

      <section aria-label="Ringkasan riwayat" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Kemasan diterima" value={collectedCount ?? "—"} hint="seluruh masa akun, bukan hanya halaman ini" icon="recycle" tone="emerald" delay={0} />
        <StatCard label="Poin final" value={wallet ? number(wallet.final_points) : "—"} hint="dari ledger demo akun Anda" icon="coins" tone="gold" delay={70} />
        <StatCard label="Poin tertunda" value={wallet ? number(wallet.pending_points) : "—"} hint="klaim siap setoran · belum final" icon="scan" tone="sky" delay={140} />
        <StatCard label="Alokasi program" value={wallet ? rupiah(wallet.program_cost_rp) : "—"} hint="simulasi biaya program · bukan pencairan tunai" icon="chart" tone="mint" delay={210} />
      </section>

      <Panel className="animate-fade-up delay-100 grid gap-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <IconTile icon="doc" tone="emerald" size="lg" />
            <div className="min-w-0">
              <h2 className="font-heading text-base font-bold text-[#131b2e] sm:text-lg">Riwayat Pemindaian &amp; Klaim</h2>
              <p className="text-xs leading-relaxed text-[#5c6b64]">Ledger demo akun Anda · status mengikuti verifikasi mitra</p>
            </div>
          </div>
          <span className="rounded-full bg-[#ecfdf5] px-3 py-1 text-[0.625rem] font-bold text-[#006948]">Data demo sintetis</span>
        </div>

        <div className="-mx-1 flex flex-wrap gap-2 px-1 py-1" role="navigation" aria-label="Filter status">
          {FILTERS.map((filter) => {
            const href = filter.status ? `/app/history?status=${filter.status}` : "/app/history";
            const current = active?.label === filter.label || (!active && !filter.status);
            return (
              <Link
                key={filter.label}
                href={href}
                aria-current={current ? "true" : undefined}
                className={`inline-flex min-h-9 items-center rounded-full px-4 py-1.5 text-xs font-bold transition-all duration-300 ${
                  current
                    ? "bg-[#006948] text-white shadow-[0_10px_20px_-12px_rgba(0,105,72,0.9)]"
                    : "border border-[#e2ece6] bg-white text-[#3d4a42] hover:-translate-y-0.5 hover:border-[#10b981] hover:bg-[#ecfdf5] hover:text-[#006948]"
                }`}
              >
                {filter.label}
              </Link>
            );
          })}
        </div>

        {page.items.length === 0 ? (
          <EmptyState icon="scan" title={`Belum ada catatan${active ? ` berstatus ${active.label.toLowerCase()}` : ""}`} body="Mulai dengan memindai kemasan kosmetik pertama Anda. Riwayat akan muncul setelah klaim dibuat.">
            <Link href="/app/scan" className="mt-1 inline-flex min-h-10 items-center gap-2 rounded-full bg-[#006948] px-4 py-2 text-xs font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#004f35]">
              <Icon name="scan" size={15} /> Pindai sekarang
            </Link>
          </EmptyState>
        ) : (
          <>
            <div className="hidden min-w-0 overflow-x-auto rounded-[1.25rem] border border-[#e2ece6] md:block">
              <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                <caption className="sr-only">Riwayat klaim kemasan akun konsumen</caption>
                <thead>
                  <tr className="bg-[#f8fbf9] text-[0.625rem] font-bold tracking-[0.12em] text-[#5c6b64] uppercase">
                    <th scope="col" className="px-4 py-3">Tanggal &amp; ID</th>
                    <th scope="col" className="px-4 py-3">Aktivitas &amp; kemasan</th>
                    <th scope="col" className="px-4 py-3">Material</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="px-4 py-3 text-right">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {page.items.map((claim) => (
                    <tr key={claim.id} className="border-t border-[#e2ece6] transition-colors duration-200 hover:bg-[#f8fbf9]">
                      <td className="px-4 py-3.5 align-middle">
                        <p className="font-semibold text-[#131b2e]">{dateLabel(claim.created_at)}</p>
                        <p className="mt-0.5 font-mono text-[0.6875rem] text-[#5c6b64]">#{claim.id.slice(0, 8)}</p>
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        <p className="font-heading text-sm font-bold break-words text-[#131b2e]">
                          {claim.product ? claim.product.name : "Produk belum teridentifikasi"}
                        </p>
                        <p className="mt-0.5 text-[0.6875rem] text-[#5c6b64]">
                          {claim.point_name ? claim.point_name : "Titik setoran belum dipilih"}
                          {CLAIM_LABELS[claim.status].tone === "success" ? " · poin final" : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        <span className="inline-flex rounded-full border border-[#d7e8df] bg-[#f8fbf9] px-2.5 py-1 text-[0.6875rem] font-semibold text-[#3d4a42]">
                          {claim.product ? materialLabel(claim.product.material_category) : "—"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-middle"><StatusChip status={claim.status} /></td>
                      <td className="px-4 py-3.5 text-right align-middle">
                        <Link href={`/app/scan/${claim.id}`} className="inline-flex items-center gap-1 text-xs font-bold text-[#006948] transition-colors hover:text-[#004f35]" aria-label={`Lihat detail klaim ${claim.id.slice(0, 8)}`}>
                          Lihat <Icon name="arrow" size={14} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="grid min-w-0 grid-cols-1 gap-2.5 md:hidden">
              {page.items.map((claim) => (
                <li key={claim.id} className="min-w-0">
                  <Link href={`/app/scan/${claim.id}`} className="group grid gap-2.5 rounded-[1.15rem] border border-[#e2ece6] bg-[#fbfdfc] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#10b98166] hover:bg-white hover:shadow-[0_14px_26px_-18px_rgba(2,21,13,0.45)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-heading text-xs font-bold text-[#131b2e]">{dateLabel(claim.created_at)}</span>
                      <StatusChip status={claim.status} />
                    </div>
                    <div>
                      <p className="font-heading text-sm font-bold break-words text-[#131b2e]">{claim.product ? claim.product.name : "Produk belum teridentifikasi"}</p>
                      <p className="mt-1 text-[0.6875rem] leading-relaxed text-[#5c6b64]">
                        #{claim.id.slice(0, 8)} · {claim.product ? materialLabel(claim.product.material_category) : "Material belum dikenal"}
                        {claim.point_name ? ` · ${claim.point_name}` : ""}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#006948]">
                      Lihat detail <Icon name="arrow" size={14} className="transition-transform duration-300 group-hover:translate-x-1" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2ece6] pt-4">
          <p className="text-[0.6875rem] leading-relaxed text-[#5c6b64]">
            Menampilkan <strong className="text-[#131b2e]">{page.items.length}</strong> klaim{totalCount !== null ? <> dari <strong className="text-[#131b2e]">{number(totalCount)}</strong> total aktivitas</> : null} · data demo akun Anda sendiri
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {page.next_cursor ? (
              <Link href={link(page.next_cursor)} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#cfe0d7] bg-white px-4 py-2 text-xs font-bold text-[#006948] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#10b981] hover:bg-[#ecfdf5]">
                Sebelumnya
              </Link>
            ) : null}
            {cursor ? (
              <Link href={active?.status ? `/app/history?status=${active.status}` : "/app/history"} className="inline-flex min-h-10 items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-[#3d4a42] transition-colors hover:bg-[#f2f3ff]">
                Kembali ke awal
              </Link>
            ) : null}
          </div>
        </div>
      </Panel>
    </div>
  );
}

export const instant = false;
