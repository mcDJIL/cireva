import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listPartnerReceipts, partnerReceiptQuery } from "@/lib/partner/service";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { DeepBanner } from "@/components/consumer/ui";

export const metadata: Metadata = { title: "Riwayat Mitra" };

const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));
const grams = (value: number | null) => value === null ? "—" : `${new Intl.NumberFormat("id-ID").format(value)} g`;
const MATERIAL_LABEL: Record<string, string> = { GLASS: "Kaca", PET: "PET", HDPE: "HDPE", PP: "PP", PMMA: "Akrilik", ALUMINIUM: "Aluminium", MIXED: "Campuran", UNKNOWN: "Tidak dikenal" };

export default async function PartnerHistoryPage() {
  const viewer = await requireRole(["PARTNER"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const [accepted, rejected] = await Promise.all([
    listPartnerReceipts(db, partnerReceiptQuery.parse({ limit: 50, result: "ACCEPTED" })).catch(() => null),
    listPartnerReceipts(db, partnerReceiptQuery.parse({ limit: 50, result: "REJECTED" })).catch(() => null),
  ]);

  const receipts = [...(accepted?.items ?? []), ...(rejected?.items ?? [])].sort((a, b) => Date.parse(b.verified_at) - Date.parse(a.verified_at));

  return <div className="mx-auto grid w-full max-w-6xl min-w-0 grid-cols-1 gap-5 sm:gap-6">
    <DeepBanner
      eyebrow="Tanda terima fisik"
      title={<>Riwayat <span className="text-[#85f8c4]">Verifikasi</span></>}
      description="Semua verifikasi fisik yang Anda catat di titik setoran organisasi ini — penerimaan dan penolakan, dengan berat dan material aktual. Token QR mentah tidak pernah ditampilkan."
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.6875rem] font-semibold text-[#e6fff2] backdrop-blur">
          <Icon name="check" size={14} className="text-[#85f8c4]" /> {accepted?.items.length ?? "—"} diterima
        </span>
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.6875rem] font-semibold text-[#e6fff2] backdrop-blur">
          <Icon name="shield" size={14} className="text-[#fbbf24]" /> Append-only tanpa data pribadi konsumen
        </span>
      </div>
    </DeepBanner>

    <section className="brand-stats-3" aria-label="Ringkasan riwayat">
      <div className="ui-card metric-card grid gap-3">
        <div className="flex items-start justify-between gap-2"><p className="font-heading text-sm font-bold">Total Diterima</p><Badge tone="success">ACCEPTED</Badge></div>
        <p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{accepted?.items.length ?? "—"} <span className="text-sm font-bold text-[var(--color-brand)]">setoran</span></p>
        <p className="ui-field-hint">{accepted ? grams(accepted.items.reduce((sum, row) => sum + (row.measured_weight_g ?? 0), 0)) : "—"} ditimbang fisik</p>
        <span className="metric-strip metric-strip-brand" aria-hidden="true" />
      </div>
      <div className="ui-card metric-card grid gap-3">
        <div className="flex items-start justify-between gap-2"><p className="font-heading text-sm font-bold">Total Ditolak</p><Badge tone="danger">REJECTED</Badge></div>
        <p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{rejected?.items.length ?? "—"} <span className="text-sm font-bold text-[var(--color-danger)]">setoran</span></p>
        <p className="ui-field-hint">Penolakan dicatat tanpa poin atau anggaran</p>
        <span className="metric-strip metric-strip-gold" aria-hidden="true" />
      </div>
      <div className="ui-card metric-card grid gap-3">
        <div className="flex items-start justify-between gap-2"><p className="font-heading text-sm font-bold">Masuk Batch</p><Badge tone="neutral">BATCH</Badge></div>
        <p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{accepted?.items.filter((row) => row.batch_id).length ?? "—"}</p>
        <p className="ui-field-hint">{accepted?.items.filter((row) => row.available_for_batch).length ?? 0} setoran siap dibatch</p>
        <span className="metric-strip metric-strip-mix" aria-hidden="true" />
      </div>
    </section>

    <section className="ui-card grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h2 className="text-lg">Log Tanda Terima</h2>
          <p className="ui-field-hint">50 verifikasi terbaru per kategori. Append-only; catatan tidak dapat diubah atau dihapus.</p>
        </div>
      </div>
      {accepted === null || rejected === null ? <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman atau periksa akses mitra Anda.</p></div>
      : receipts.length === 0 ? <div className="ui-state"><p className="ui-state-title">Belum ada verifikasi</p><p className="ui-muted">Riwayat muncul setelah Anda menerima atau menolak setoran di titik serah.</p></div>
      : <div className="ui-table-region">
        <table className="ui-table">
          <caption>Riwayat verifikasi fisik mitra</caption>
          <thead><tr><th scope="col">Waktu</th><th scope="col">Produk</th><th scope="col">Hasil</th><th scope="col">Berat</th><th scope="col">Batch</th></tr></thead>
          <tbody>{receipts.map((row) => <tr key={row.claim_id}>
            <td>{dateLabel(row.verified_at)}</td>
            <td><span className="font-semibold">{row.product_name}</span><span className="ui-field-hint block">{row.sku} · {MATERIAL_LABEL[row.material_category ?? "UNKNOWN"]} · {row.brand_name}</span></td>
            <td><Badge tone={row.result === "ACCEPTED" ? "success" : "danger"}>{row.result === "ACCEPTED" ? "Diterima" : "Ditolak"}</Badge></td>
            <td className="tabular-nums">{row.result === "ACCEPTED" ? grams(row.measured_weight_g) : "—"}</td>
            <td>{row.batch_id ? <span className="ui-field-hint">#{row.batch_id.slice(0, 8)}</span> : row.available_for_batch ? <Badge tone="warning">Siap batch</Badge> : <span className="ui-field-hint">—</span>}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      <p className="ui-field-hint flex items-start gap-2"><Icon name="shield" size={15} className="mt-0.5 flex-none text-[var(--color-brand)]" /> Riwayat menampilkan produk dan waktu WIB tanpa identitas konsumen; alasan penolakan tidak memuat data pribadi.</p>
    </section>
  </div>;
}

export const instant = false;