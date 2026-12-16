import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listPartnerBatches, listPartnerReceipts, partnerBatchQuery, partnerReceiptQuery } from "@/lib/partner/service";
import { Icon } from "@/components/public/icon";
import { DeepBanner } from "@/components/consumer/ui";
import { StatusChip } from "@/components/ui/status-chip";
import { BatchBuilder } from "@/components/partner/batch-builder";
import { DispatchRow } from "@/components/partner/dispatch-row";
import { MATERIAL_LABEL, grams, wib } from "@/components/partner/labels";

export const metadata: Metadata = { title: "Batch Kemasan" };

export default async function BatchesPage() {
  const viewer = await requireRole(["PARTNER"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const [batches, available] = await Promise.all([
    listPartnerBatches(db, "collection", partnerBatchQuery.parse({ limit: 50 })).catch(() => null),
    listPartnerReceipts(db, partnerReceiptQuery.parse({ limit: 100, unbatched: "1" })).catch(() => null),
  ]);

  const list = batches?.items ?? [];
  const receivedCount = list.filter((batch) => batch.status === "RECEIVED").length;
  const doneCount = list.filter((batch) => ["RECOVERED", "PARTIALLY_RECOVERED", "NOT_RECOVERED"].includes(batch.status)).length;

  return <div className="mx-auto grid w-full max-w-6xl min-w-0 grid-cols-1 gap-5 sm:gap-6">
    <DeepBanner
      eyebrow="Pengumpulan · satu brand satu material"
      title={<>Batch <span className="text-[#85f8c4]">Kemasan</span></>}
      description="Kelompokkan setoran yang sudah diterima menjadi batch. Batch langsung diproses oleh organisasi Anda di halaman Pengolahan & Recovery — satu item hanya dapat berada dalam satu batch."
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.6875rem] font-semibold text-[#e6fff2] backdrop-blur">
          <Icon name="box" size={14} className="text-[#85f8c4]" /> {receivedCount} siap diolah
        </span>
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.6875rem] font-semibold text-[#e6fff2] backdrop-blur">
          <Icon name="check" size={14} className="text-[#fbbf24]" /> {doneCount} selesai
        </span>
      </div>
    </DeepBanner>

    <div className="brand-columns">
      <section className="ui-card grid content-start gap-4" aria-label="Buat batch dari setoran tersedia">
        <div className="grid gap-1">
          <h2 className="text-lg">Buat Batch Baru</h2>
          <p className="ui-field-hint">Pilih setoran dari satu brand dan satu kategori material. Batch diproses oleh organisasi Anda sendiri.</p>
        </div>
        {available === null ? <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman.</p></div>
        : <BatchBuilder available={available.items.filter((row) => row.available_for_batch)} />}
      </section>

      <section className="ui-card grid content-start gap-4" aria-label="Daftar batch pengumpulan">
        <div className="grid gap-1">
          <h2 className="text-lg">Batch Pengumpulan</h2>
          <p className="ui-field-hint">Batch yang Anda buat, langsung diproses oleh organisasi Anda.</p>
        </div>
        {batches === null ? <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman.</p></div>
        : list.length === 0 ? <div className="ui-state"><p className="ui-state-title">Belum ada batch</p><p className="ui-muted">Batch muncul setelah Anda mengelompokkan setoran yang diterima.</p></div>
        : <ul className="grid gap-2">
          {list.map((batch) => <li key={batch.batch_id} className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="grid gap-0.5">
                <p className="font-heading text-sm font-bold">#{batch.batch_id.slice(0, 8)}</p>
                <p className="ui-field-hint">{MATERIAL_LABEL[batch.material_category] ?? batch.material_category} · {batch.item_count} unit · {grams(batch.collected_weight_g)}</p>
              </div>
              <StatusChip kind="batch" status={batch.status} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="ui-field-hint">Dibuat {wib(batch.created_at)} WIB</p>
              <DispatchRow batchId={batch.batch_id} status={batch.status} />
            </div>
          </li>)}
        </ul>}
        <p className="ui-field-hint flex items-start gap-2"><Icon name="box" size={15} className="mt-0.5 flex-none text-[var(--color-brand)]" /> Massa batch adalah penjumlahan berat aktual per item; pemulihan dicatat terpisah oleh pengolah, tidak dikalikan jumlah item.</p>
      </section>
    </div>
  </div>;
}

export const instant = false;