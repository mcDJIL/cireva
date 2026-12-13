import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listPartnerReceipts, listPartnerBatches, listProcessorOptions, partnerReceiptQuery, partnerBatchQuery } from "@/lib/partner/service";
import { brandPeriods } from "@/lib/brand/period";
import { Badge } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import { MATERIAL_LABEL, grams, wib } from "@/components/partner/labels";

export const metadata: Metadata = { title: "Portal Mitra" };

function StatCard({ label, chip, tone = "neutral", value, sub, strip }: { label: string; chip: string; tone?: "neutral" | "demo" | "success" | "warning"; value: string; sub: string; strip: string }) {
  return <div className="ui-card metric-card grid content-between gap-3">
    <div className="flex items-start justify-between gap-2"><p className="font-heading text-sm font-bold">{label}</p><Badge tone={tone}>{chip}</Badge></div>
    <p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{value}</p>
    <p className="ui-field-hint">{sub}</p>
    <span className={`metric-strip ${strip}`} aria-hidden="true" />
  </div>;
}

export default async function PartnerHomePage() {
  const viewer = await requireRole(["PARTNER"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const partnerOrgs = viewer.memberships.filter((membership) => membership.role === "PARTNER");
  const periods = brandPeriods();

  const [todayReceipts, available, collection, processing, processors] = await Promise.all([
    listPartnerReceipts(db, partnerReceiptQuery.parse({ limit: 100 })).catch(() => null),
    listPartnerReceipts(db, partnerReceiptQuery.parse({ limit: 100, unbatched: "1" })).catch(() => null),
    listPartnerBatches(db, "collection", partnerBatchQuery.parse({ limit: 100 })).catch(() => null),
    listPartnerBatches(db, "processing", partnerBatchQuery.parse({ limit: 100 })).catch(() => null),
    listProcessorOptions(db).catch(() => []),
  ]);

  const accepted = (todayReceipts?.items ?? []).filter((row) => row.result === "ACCEPTED");
  const rejected = (todayReceipts?.items ?? []).filter((row) => row.result === "REJECTED");
  const collectedGrams = accepted.reduce((sum, row) => sum + (row.measured_weight_g ?? 0), 0);
  const availableCount = available?.items.length ?? 0;
  const receivedCount = (processing?.items ?? []).filter((batch) => batch.status === "RECEIVED").length;
  const inTransitCount = (processing?.items ?? []).filter((batch) => batch.status === "IN_TRANSIT").length;
  const recent = (todayReceipts?.items ?? []).slice(0, 5);
  const processingBatches = (processing?.items ?? []).filter((batch) => ["IN_TRANSIT", "RECEIVED", "PARTIALLY_RECOVERED"].includes(batch.status)).slice(0, 4);

  return <div className="brand-home">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="grid max-w-2xl gap-2">
        <div className="flex flex-wrap gap-2">
          <Badge tone="demo">Portal mitra · data demo</Badge>
          <Badge tone="neutral">{partnerOrgs[0]?.orgName ?? "Mitra"}</Badge>
        </div>
        <h1>Operasional Mitra & <span className="green-text">Pemulihan Kemasan</span></h1>
        <p className="ui-muted">Verifikasi QR setoran, kelola batch, dan catat pemulihan gram aktual. Pengumpulan dan pengolahan memakai otorisasi organisasi PARTNER yang sah.</p>
      </div>
      <div className="ui-card flex flex-wrap items-center gap-2 !py-3">
        <span className="size-2.5 rounded-full bg-[var(--color-brand)]" aria-hidden="true" />
        <p className="font-heading text-sm font-bold">{processors.length} organisasi mitra pengolah aktif</p>
      </div>
    </header>

    <section className="brand-stats" aria-label="Ringkasan operasional mitra">
      <StatCard label="Setoran Diterima" chip="AKTUAL" tone="success" value={`${accepted.length} unit`} sub={`${grams(collectedGrams)} ditimbang fisik · ${rejected.length} ditolak`} strip="metric-strip-brand" />
      <StatCard label="Siap Dibatch" chip="ANTREAN" tone={availableCount > 0 ? "warning" : "neutral"} value={`${availableCount} item`} sub="Diterima mitra, belum masuk batch manapun" strip="metric-strip-mix" />
      <StatCard label="Batch Pengumpulan" chip="BATCH" value={`${collection?.items.length ?? 0} batch`} sub={`${inTransitCount} dalam pengiriman ke pengolah`} strip="metric-strip-brand" />
      <StatCard label="Menunggu Hasil Pengolahan" chip="PENGOLAHAN" tone={receivedCount > 0 ? "warning" : "neutral"} value={`${receivedCount} batch`} sub="Diterima pengolah, hasil pemulihan belum dicatat" strip="metric-strip-gold" />
    </section>

    <div className="brand-columns">
      <section className="ui-card grid gap-4" aria-label="Aktivitas verifikasi terbaru">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <h2 className="text-lg">Aktivitas Verifikasi Terbaru</h2>
            <p className="ui-field-hint">Tanda terima fisik dari titik setoran Anda. Poin konsumen final hanya setelah penerimaan.</p>
          </div>
          <Link href="/partner/verify" className="ui-button ui-button-primary min-h-9"><Icon name="qr" size={15} /> Verifikasi QR</Link>
        </div>
        {todayReceipts === null ? <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman atau periksa akses organisasi mitra Anda.</p></div>
        : recent.length === 0 ? <div className="ui-state"><p className="ui-state-title">Belum ada setoran</p><p className="ui-muted">Setoran muncul setelah Anda memverifikasi QR konsumen di titik serah.</p></div>
        : <ul className="grid gap-2">
          {recent.map((row) => <li key={row.claim_id} className="flex flex-wrap items-center gap-3 rounded-[var(--radius-control)] border border-[var(--color-border)] p-3">
            <span className={`grid size-10 flex-none place-items-center rounded-[var(--radius-control)] ${row.result === "ACCEPTED" ? "bg-[var(--color-success-bg)] text-[var(--color-brand)]" : "bg-[var(--color-danger-bg)] text-[var(--color-danger)]"}`} aria-hidden="true"><Icon name={row.result === "ACCEPTED" ? "check" : "scale"} size={17} /></span>
            <div className="grid min-w-0 flex-1 gap-0.5">
              <p className="font-heading text-sm font-bold">{row.product_name} <span className="ui-field-hint">· {row.brand_name}</span></p>
              <p className="ui-field-hint">{row.result === "ACCEPTED" ? `${grams(row.measured_weight_g)} · ${MATERIAL_LABEL[row.material_category ?? "UNKNOWN"]}` : "Ditolak"} · {wib(row.verified_at)} WIB</p>
            </div>
            <Badge tone={row.result === "ACCEPTED" ? "success" : "danger"}>{row.result === "ACCEPTED" ? (row.batch_id ? "Dibatch" : "Siap batch") : "Ditolak"}</Badge>
          </li>)}
        </ul>}
      </section>

      <section className="ui-card grid content-start gap-4" aria-label="Batch dalam pengolahan">
        <div className="grid gap-1">
          <h2 className="text-lg">Batch Dalam Pengolahan</h2>
          <p className="ui-field-hint">Batch yang Anda kirim dan diproses organisasi pengolahan. Hasil bersifat per batch, bukan per botol.</p>
        </div>
        {processing === null ? <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman.</p></div>
        : processingBatches.length === 0 ? <div className="ui-state"><p className="ui-state-title">Tidak ada batch berjalan</p><p className="ui-muted">Batch yang dikirim ke pengolah akan tampil di sini beserta status pemulihannya.</p></div>
        : <ul className="grid gap-3">
          {processingBatches.map((batch) => {
            return <li key={batch.batch_id} className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-heading text-sm font-bold">#{batch.batch_id.slice(0, 8)}</p>
                <StatusChip kind="batch" status={batch.status} />
              </div>
              <p className="ui-field-hint">{MATERIAL_LABEL[batch.material_category] ?? batch.material_category} · {batch.item_count} unit · {grams(batch.collected_weight_g)} terkumpul</p>
            </li>;
          })}
        </ul>}
        <div className="ui-actions">
          <Link href="/partner/batches" className="ui-button ui-button-secondary flex-1"><Icon name="box" size={15} /> Batch Kemasan</Link>
          <Link href="/partner/processing" className="ui-button ui-button-secondary flex-1"><Icon name="recovery" size={15} /> Pengolahan</Link>
        </div>
        <p className="ui-field-hint">Periode ringkasan: {wib(`${periods.current.from}T00:00:00+07:00`)} WIB. Angka rupiah dan poin bersifat simulasi.</p>
      </section>
    </div>
  </div>;
}

export const instant = false;