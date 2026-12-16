import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listPartnerBatches, partnerBatchQuery } from "@/lib/partner/service";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import { DeepBanner } from "@/components/consumer/ui";
import { ProcessingRow } from "@/components/partner/processing-row";
import { MATERIAL_LABEL, grams, wib } from "@/components/partner/labels";

export const metadata: Metadata = { title: "Pengolahan & Recovery" };

export default async function ProcessingPage() {
  const viewer = await requireRole(["PARTNER"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const batches = await listPartnerBatches(db, "processing", partnerBatchQuery.parse({ limit: 50 })).catch(() => null);
  const list = batches?.items ?? [];
  const active = list.filter((batch) => batch.status === "RECEIVED");
  const done = list.filter((batch) => ["RECOVERED", "PARTIALLY_RECOVERED", "NOT_RECOVERED"].includes(batch.status));
  const receivedGrams = done.reduce((sum, batch) => sum + batch.collected_weight_g, 0);

  return <div className="mx-auto grid w-full max-w-6xl min-w-0 grid-cols-1 gap-5 sm:gap-6">
    <DeepBanner
      eyebrow="Pengolahan · massa per batch"
      title={<>Pengolahan &amp; <span className="text-[#85f8c4]">Recovery</span></>}
      description="Batch yang Anda terima langsung siap diolah. Unggah bukti foto, catat hasil pemulihan gram aktual, lalu tinjau hasilnya kapan saja. Selisih massa wajib dijelaskan; hasil sebagian diungkap jujur."
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.6875rem] font-semibold text-[#e6fff2] backdrop-blur">
          <Icon name="recycle" size={14} className="text-[#85f8c4]" /> {active.length} batch aktif
        </span>
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.6875rem] font-semibold text-[#e6fff2] backdrop-blur">
          <Icon name="check" size={14} className="text-[#fbbf24]" /> {done.length} selesai
        </span>
        <span className="inline-flex items-center gap-2 rounded-full border border-[#fbbf2455] bg-[#fbbf241f] px-3 py-1 text-[0.6875rem] font-semibold text-[#fde68a] backdrop-blur">
          Pemulihan per batch, bukan per botol
        </span>
      </div>
    </DeepBanner>

    <section className="ui-card grid content-start gap-4" aria-label="Batch menunggu pengolahan">
      <div className="grid gap-1">
        <h2 className="text-lg">Batch Menunggu Pengolahan</h2>
        <p className="ui-field-hint">Batch dari organisasi Anda yang sudah diterima dan siap dicatat hasil pemulihannya.</p>
      </div>
      {batches === null ? <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman atau periksa akses pengolahan Anda.</p></div>
      : active.length === 0 ? <div className="ui-state"><p className="ui-state-title">Tidak ada batch menunggu hasil</p><p className="ui-muted">Batch baru dari halaman Batch Kemasan langsung masuk ke sini dengan status diterima.</p></div>
      : <ul className="grid gap-3">
        {active.map((batch) => <li key={batch.batch_id} className="flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4">
          <div className="grid min-w-0 flex-1 gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-heading text-sm font-bold">#{batch.batch_id.slice(0, 8)}</p>
              <StatusChip kind="batch" status={batch.status} />
            </div>
            <p className="ui-field-hint">{MATERIAL_LABEL[batch.material_category] ?? batch.material_category} · {batch.item_count} unit · {grams(batch.collected_weight_g)} terkumpul · dibuat {wib(batch.created_at)} WIB</p>
          </div>
          <ProcessingRow batchId={batch.batch_id} status={batch.status} />
        </li>)}
      </ul>}
    </section>

    <section className="ui-card grid content-start gap-4" aria-label="Batch selesai diproses">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h2 className="text-lg">Riwayat Pengolahan</h2>
          <p className="ui-field-hint">Hasil pemulihan per batch yang sudah ditutup — buka &quot;Lihat hasil&quot; untuk ringkasan lengkap beserta bukti foto. Total massa terkumpul yang diproses: {grams(receivedGrams)}.</p>
        </div>
      </div>
      {done.length === 0 ? <div className="ui-state"><p className="ui-state-title">Belum ada hasil</p><p className="ui-muted">Batch yang selesai diproses akan muncul di sini beserta status pemulihannya.</p></div>
      : <ul className="grid gap-3">
        {done.map((batch) => <li key={batch.batch_id} className="flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4">
          <div className="grid min-w-0 flex-1 gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-heading text-sm font-bold">#{batch.batch_id.slice(0, 8)}</p>
              <StatusChip kind="batch" status={batch.status} />
            </div>
            <p className="ui-field-hint">{MATERIAL_LABEL[batch.material_category] ?? batch.material_category} · {batch.item_count} unit · {grams(batch.collected_weight_g)} terkumpul</p>
          </div>
          <ProcessingRow batchId={batch.batch_id} status={batch.status} />
        </li>)}
      </ul>}
      <p className="ui-field-hint flex items-start gap-2"><Icon name="scale" size={15} className="mt-0.5 flex-none text-[var(--color-brand)]" /> Pemulihan dihitung dari massa batch, bukan per botol; status item tidak otomatis menjadi pulih saat batch sebagian.</p>
    </section>
  </div>;
}

export const instant = false;