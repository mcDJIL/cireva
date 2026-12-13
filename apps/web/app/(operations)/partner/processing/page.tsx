import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listPartnerBatches, partnerBatchQuery } from "@/lib/partner/service";
import { Badge } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import { ProcessingRow } from "@/components/partner/processing-row";
import { MATERIAL_LABEL, grams, wib } from "@/components/partner/labels";

export const metadata: Metadata = { title: "Pengolahan & Recovery" };

export default async function ProcessingPage() {
  const viewer = await requireRole(["PARTNER"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const batches = await listPartnerBatches(db, "processing", partnerBatchQuery.parse({ limit: 50 })).catch(() => null);
  const list = batches?.items ?? [];
  const active = list.filter((batch) => ["IN_TRANSIT", "RECEIVED"].includes(batch.status));
  const done = list.filter((batch) => ["RECOVERED", "PARTIALLY_RECOVERED", "NOT_RECOVERED"].includes(batch.status));
  const receivedGrams = done.reduce((sum, batch) => sum + batch.collected_weight_g, 0);

  return <div className="brand-home">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="grid max-w-2xl gap-2">
        <div className="flex flex-wrap gap-2"><Badge tone="demo">Pengolahan · demo</Badge><Badge tone="neutral">Massa per batch</Badge></div>
        <h1>Pengolahan & <span className="green-text">Recovery</span></h1>
        <p className="ui-muted">Terima batch dari mitra pengumpul, unggah bukti foto, lalu catat hasil pemulihan gram aktual. Selisih massa wajib dijelaskan; hasil sebagian diungkap jujur.</p>
      </div>
      <div className="ui-card flex flex-wrap items-center gap-2 !py-3"><span className="size-2.5 rounded-full bg-[var(--color-brand)]" aria-hidden="true" /><p className="font-heading text-sm font-bold">{active.length} batch aktif · {done.length} selesai</p></div>
    </header>

    <section className="ui-card grid content-start gap-4" aria-label="Batch menunggu pengolahan">
      <div className="grid gap-1">
        <h2 className="text-lg">Batch Menunggu Pengolahan</h2>
        <p className="ui-field-hint">Batch yang ditugaskan ke organisasi Anda: dalam pengiriman atau sudah diterima, menunggu hasil.</p>
      </div>
      {batches === null ? <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman atau periksa akses pengolahan Anda.</p></div>
      : active.length === 0 ? <div className="ui-state"><p className="ui-state-title">Tidak ada batch aktif</p><p className="ui-muted">Batch masuk ke sini setelah mitra pengumpul mengirimkannya ke organisasi Anda.</p></div>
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
          <p className="ui-field-hint">Hasil pemulihan per batch yang sudah ditutup. Total massa terkumpul yang diproses: {grams(receivedGrams)}.</p>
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