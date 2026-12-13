import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listPartnerBatches, listPartnerReceipts, listProcessorOptions, partnerBatchQuery, partnerReceiptQuery } from "@/lib/partner/service";
import { Badge } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import { BatchBuilder } from "@/components/partner/batch-builder";
import { DispatchRow } from "@/components/partner/dispatch-row";
import { MATERIAL_LABEL, grams, wib } from "@/components/partner/labels";

export const metadata: Metadata = { title: "Batch Kemasan" };

export default async function BatchesPage() {
  const viewer = await requireRole(["PARTNER"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const [batches, available, processors] = await Promise.all([
    listPartnerBatches(db, "collection", partnerBatchQuery.parse({ limit: 50 })).catch(() => null),
    listPartnerReceipts(db, partnerReceiptQuery.parse({ limit: 100, unbatched: "1" })).catch(() => null),
    listProcessorOptions(db).catch(() => []),
  ]);

  const list = batches?.items ?? [];
  const openCount = list.filter((batch) => batch.status === "OPEN").length;
  const transitCount = list.filter((batch) => batch.status === "IN_TRANSIT").length;

  return <div className="brand-home">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="grid max-w-2xl gap-2">
        <div className="flex flex-wrap gap-2"><Badge tone="demo">Pengumpulan · demo</Badge><Badge tone="neutral">Satu brand · satu material</Badge></div>
        <h1>Batch <span className="green-text">Kemasan</span></h1>
        <p className="ui-muted">Kelompokkan setoran yang sudah diterima menjadi batch, lalu kirim ke mitra pengolah. Satu item hanya dapat berada dalam satu batch.</p>
      </div>
      <div className="ui-card flex flex-wrap items-center gap-2 !py-3"><span className="size-2.5 rounded-full bg-[var(--color-brand)]" aria-hidden="true" /><p className="font-heading text-sm font-bold">{openCount} siap kirim · {transitCount} dalam pengiriman</p></div>
    </header>

    <div className="brand-columns">
      <section className="ui-card grid content-start gap-4" aria-label="Buat batch dari setoran tersedia">
        <div className="grid gap-1">
          <h2 className="text-lg">Buat Batch Baru</h2>
          <p className="ui-field-hint">Pilih setoran dari satu brand dan satu kategori material, lalu tentukan mitra pengolah.</p>
        </div>
        {available === null ? <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman.</p></div>
        : processors.length === 0 ? <div className="ui-state"><p className="ui-state-title">Belum ada mitra pengolah</p><p className="ui-muted">Minta admin mengaktifkan organisasi mitra pengolah sebelum membuat batch.</p></div>
        : <BatchBuilder available={available.items.filter((row) => row.available_for_batch)} processors={processors} />}
      </section>

      <section className="ui-card grid content-start gap-4" aria-label="Daftar batch pengumpulan">
        <div className="grid gap-1">
          <h2 className="text-lg">Batch Pengumpulan</h2>
          <p className="ui-field-hint">Batch yang Anda buat beserta status pengiriman ke pengolah.</p>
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