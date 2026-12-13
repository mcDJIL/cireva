"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import { ApiError, claimApi } from "@/lib/claims/client";
import { MATERIAL_LABEL, grams, wib, pct } from "./labels";
import type { PartnerBatchDetail } from "@/lib/partner/service";
import type { BatchStatus } from "@/lib/ui/status";

type Props = { batchId: string; initialStatus: BatchStatus; onClose?: () => void };
type Receipt = { batch_id: string; status: string };

export function DispatchPanel({ batchId, initialStatus, onClose }: Props) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<PartnerBatchDetail | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    claimApi<PartnerBatchDetail>(`/api/v1/partner/batches/${batchId}`)
      .then((data) => { if (alive) setDetail(data); })
      .catch(() => { if (alive) setDetail(null); });
    return () => { alive = false; };
  }, [batchId, status]);

  useEffect(() => {
    const dialog = document.getElementById("partner-batch-dialog") as HTMLDialogElement | null;
    if (dialogOpen && dialog && !dialog.open) dialog.showModal();
    if (!dialogOpen && dialog?.open) dialog.close();
  }, [dialogOpen]);

  const dispatch = async () => {
    setBusy(true); setError(null);
    try {
      const data = await claimApi<Receipt>(`/api/v1/partner/batches/${batchId}/dispatch`, {
        method: "POST", headers: { "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: "{}",
      });
      setStatus(data.status as BatchStatus);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti.");
    } finally { setBusy(false); }
  };

  const progress = detail ? pct(detail.recovered_weight_g, detail.received_weight_g) : null;

  return <>
    <button type="button" onClick={() => setDialogOpen(true)} className="ui-button ui-button-ghost min-h-8 !px-3 !py-1 text-xs">
      <Icon name="eye" size={14} /> Detail
    </button>
    <dialog id="partner-batch-dialog" aria-label="Detail batch kemasan" className="batch-dialog"
      onClose={() => { setDialogOpen(false); onClose?.(); }}
      onClick={(event) => { if (event.target === event.currentTarget) setDialogOpen(false); }}>
      <div className="grid gap-5 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <h2 className="text-lg">Batch #{batchId.slice(0, 8)}</h2>
            <p className="ui-field-hint">Sisi pengumpulan · kirim ke mitra pengolah setelah pengepakan.</p>
          </div>
          <div className="flex items-center gap-2">
            <StatusChip kind="batch" status={status} />
            <button type="button" onClick={() => setDialogOpen(false)} className="ui-button ui-button-ghost ui-icon-button" aria-label="Tutup detail batch"><Icon name="chevron" size={16} /></button>
          </div>
        </div>

        {error ? <p role="alert" className="ui-notice ui-tone-danger">{error}</p> : null}

        {!detail ? <span className="ui-skeleton" aria-hidden="true" /> : <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Terkumpul", value: grams(detail.collected_weight_g) },
              { label: "Diterima", value: grams(detail.received_weight_g) },
              { label: "Dipulihkan", value: grams(detail.recovered_weight_g) },
              { label: "Residu", value: grams(detail.residual_weight_g) },
            ].map((item) => <div key={item.label} className="rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] p-3">
              <p className="ui-field-hint">{item.label}</p>
              <p className="font-heading text-sm font-bold tabular-nums">{item.value}</p>
            </div>)}
          </div>
          <p className="ui-field-hint">{MATERIAL_LABEL[detail.material_category] ?? detail.material_category} · {detail.items.length} unit · {progress !== null ? `laju pemulihan ${progress}%` : "laju pemulihan belum final"}</p>

          <div className="ui-table-region">
            <table className="ui-table"><caption>Item batch</caption>
              <thead><tr><th scope="col">SKU</th><th scope="col">Status</th><th scope="col">Berat</th></tr></thead>
              <tbody>{detail.items.map((item) => <tr key={item.claim_id}><td>{item.sku}</td><td><StatusChip status={item.status as never} /></td><td className="tabular-nums">{grams(item.measured_weight_g)}</td></tr>)}</tbody>
            </table>
          </div>

          {detail.events.length > 0 ? <div className="grid gap-2">
            <p className="font-heading text-sm font-bold">Catatan pengolahan</p>
            <ul className="grid gap-2">
              {detail.events.map((event) => <li key={event.id} className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 text-sm">
                <span className="font-semibold">{event.event_type === "RECEIPT" ? "Penerimaan" : "Hasil pemulihan"}</span> · {wib(event.recorded_at)} WIB
                <span className="ui-field-hint block">{event.event_type === "RECEIPT" ? `Diterima ${grams(event.received_weight_g)}` : `Pulih ${grams(event.recovered_weight_g)} · residu ${grams(event.residual_weight_g)}`}{event.has_reason ? " · ada catatan selisih" : ""}</span>
              </li>)}
            </ul>
          </div> : null}

          {status === "OPEN" ? <button type="button" onClick={dispatch} disabled={busy} className="ui-button ui-button-primary w-fit">
            {busy ? <><span className="ui-spinner" aria-hidden="true" /> Mengirim…</> : <><Icon name="arrow" size={16} /> Kirim ke mitra pengolah</>}
          </button> : <p className="ui-field-hint flex items-center gap-2"><Badge tone="success">Terkirim</Badge> Batch sudah dalam pengiriman; pembaruan berikutnya dicatat mitra pengolah.</p>}
        </div>}
      </div>
    </dialog>
  </>;
}