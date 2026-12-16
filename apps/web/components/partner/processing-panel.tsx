"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import { FormField, Input } from "@/components/ui/form-field";
import { ApiError, claimApi } from "@/lib/claims/client";
import { MATERIAL_LABEL, grams, wib, pct } from "./labels";
import type { PartnerBatchDetail } from "@/lib/partner/service";
import type { BatchStatus } from "@/lib/ui/status";

type Props = { batchId: string; initialStatus: BatchStatus; onClose?: () => void };
type Receipt = { batch_id: string; status: string; received_weight_g?: number; recovered_weight_g?: number; residual_weight_g?: number; processor_earned_rp?: number; processor_unearned_released_rp?: number };

export function ProcessingPanel({ batchId, initialStatus, onClose }: Props) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [detail, setDetail] = useState<PartnerBatchDetail | null>(null);
  const [reload, setReload] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busy, setBusy] = useState<null | "dispatch" | "evidence" | "receive" | "outcome">(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [received, setReceived] = useState("");
  const [recovered, setRecovered] = useState("");
  const [residual, setResidual] = useState("");
  const [reason, setReason] = useState("");
  const [evidenceId, setEvidenceId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    claimApi<PartnerBatchDetail>(`/api/v1/partner/batches/${batchId}`)
      .then((data) => { if (alive) setDetail(data); })
      .catch(() => { if (alive) setDetail(null); });
    return () => { alive = false; };
  }, [batchId, status, reload]);
  useEffect(() => {
    const dialog = document.getElementById("partner-processing-dialog") as HTMLDialogElement | null;
    if (dialogOpen && dialog && !dialog.open) dialog.showModal();
    if (!dialogOpen && dialog?.open) dialog.close();
  }, [dialogOpen]);

  // Private, normalized WebP evidence scoped to this batch.
  const uploadEvidence = async (file: File) => {
    setBusy("evidence"); setError(null); setNotice(null);
    try {
      const form = new FormData();
      form.append("image", file);
      const data = await claimApi<{ id: string; batch_id: string }>(`/api/v1/partner/processing/batches/${batchId}/evidence`, { method: "POST", body: form });
      setEvidenceId(data.id);
      setNotice("Bukti foto tersimpan privat untuk batch ini.");
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Bukti gagal diunggah. Coba lagi.");
    } finally { setBusy(null); }
  };

  // Unified PARTNER org processes its own batches: an OPEN batch is started in
  // place (internal dispatch) and then continues with the normal receive flow.
  const startProcessing = async () => {
    setBusy("dispatch"); setError(null); setNotice(null);
    try {
      const data = await claimApi<{ batch_id: string; status: string }>(`/api/v1/partner/batches/${batchId}/dispatch`, {
        method: "POST", headers: { "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: "{}",
      });
      setStatus(data.status as BatchStatus);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti.");
    } finally { setBusy(null); }
  };

  const receive = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!evidenceId) { setError("Unggah bukti foto penerimaan terlebih dahulu."); return; }
    const value = Number(received);
    if (!Number.isInteger(value) || value <= 0) { setError("Masukkan berat diterima dalam gram (bilangan bulat positif)."); return; }
    setBusy("receive"); setError(null); setNotice(null);
    try {
      const data = await claimApi<Receipt>(`/api/v1/partner/processing/batches/${batchId}/receive`, {
        method: "POST", headers: { "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ received_weight_g: value, evidence_id: evidenceId, ...(reason.trim() ? { reason: reason.trim() } : {}) }),
      });
      setStatus(data.status as BatchStatus); setNotice(`Penerimaan tercatat: ${grams(data.received_weight_g ?? null)}.`); setEvidenceId(null); setReceived("");
      setReload((value) => value + 1); router.refresh();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti.");
    } finally { setBusy(null); }
  };

  const outcome = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!evidenceId) { setError("Unggah bukti foto hasil pemulihan terlebih dahulu."); return; }
    const r = Number(recovered), res = Number(residual);
    if (!Number.isInteger(r) || r < 0 || !Number.isInteger(res) || res < 0) { setError("Masukkan berat pulih dan residu dalam gram (bilangan bulat, boleh 0)."); return; }
    setBusy("outcome"); setError(null); setNotice(null);
    try {
      const data = await claimApi<Receipt>(`/api/v1/partner/processing/batches/${batchId}/outcome`, {
        method: "POST", headers: { "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ recovered_weight_g: r, residual_weight_g: res, evidence_id: evidenceId, ...(reason.trim() ? { reason: reason.trim() } : {}) }),
      });
      setStatus(data.status as BatchStatus);
      setNotice(`Hasil dicatat: pulih ${grams(data.recovered_weight_g ?? null)}. Insentif pengolah ${new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(data.processor_earned_rp ?? 0)}.`);
      setEvidenceId(null); setRecovered(""); setResidual("");
      setReload((value) => value + 1); router.refresh();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti.");
    } finally { setBusy(null); }
  };

  const progress = detail ? pct(detail.recovered_weight_g, detail.received_weight_g) : null;
  const final = ["RECOVERED", "PARTIALLY_RECOVERED", "NOT_RECOVERED"].includes(status);

  return <>
    <button type="button" onClick={() => setDialogOpen(true)} className="ui-button ui-button-secondary min-h-9">
      <Icon name="recovery" size={15} /> {["OPEN", "IN_TRANSIT"].includes(status) ? "Terima batch" : final ? "Lihat hasil" : "Catat hasil"}
    </button>
    <dialog id="partner-processing-dialog" aria-label="Pengolahan dan pemulihan batch" className="batch-dialog"
      onClose={() => { setDialogOpen(false); onClose?.(); }}
      onClick={(event) => { if (event.target === event.currentTarget) setDialogOpen(false); }}>
      <div className="grid gap-5 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <h2 className="text-lg">Pengolahan #{batchId.slice(0, 8)}</h2>
            <p className="ui-field-hint">Sisi pengolahan · catat massa diterima dan hasil pemulihan yang terukur.</p>
          </div>
          <div className="flex items-center gap-2">
            <StatusChip kind="batch" status={status} />
            <button type="button" onClick={() => setDialogOpen(false)} className="ui-button ui-button-ghost ui-icon-button" aria-label="Tutup pengolahan"><Icon name="chevron" size={16} /></button>
          </div>
        </div>

        {error ? <p role="alert" className="ui-notice ui-tone-danger">{error}</p> : null}
        {notice ? <p className="ui-notice ui-tone-success">{notice}</p> : null}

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
          <p className="ui-field-hint">{MATERIAL_LABEL[detail.material_category] ?? detail.material_category} · {detail.items.length} unit · {progress !== null ? `laju pemulihan ${progress}% (batch)` : "hasil belum final"}. Massa pemulihan hanya per batch — bukan bukti tiap botol pulih.</p>

          {detail.events.length > 0 ? <ul className="grid gap-2">
            {detail.events.map((event) => <li key={event.id} className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 text-sm">
              <span className="font-semibold">{event.event_type === "RECEIPT" ? "Penerimaan" : "Hasil pemulihan"}</span> · {wib(event.recorded_at)} WIB
              <span className="ui-field-hint block">{event.event_type === "RECEIPT" ? `Diterima ${grams(event.received_weight_g)}` : `Pulih ${grams(event.recovered_weight_g)} · residu ${grams(event.residual_weight_g)}`}{event.has_reason ? " · ada catatan selisih" : ""}</span>
            </li>)}
          </ul> : null}

          {!final ? <div className="grid gap-3 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4">
            <p className="font-heading text-sm font-bold">Bukti foto (privat)</p>
            <p className="ui-field-hint">Wajib untuk setiap penerimaan dan hasil. Hanya WebP/JPEG/PNG ≤5 MB; disimpan privat ter-scope batch.</p>
            <input type="file" accept="image/jpeg,image/png,image/webp" className="ui-control" aria-label="Unggah bukti foto batch"
              onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadEvidence(file); event.target.value = ""; }} disabled={busy === "evidence"} />
            {busy === "evidence" ? <p className="ui-field-hint">Mengunggah bukti…</p> : evidenceId ? <Badge tone="success">Bukti siap</Badge> : null}
            <FormField id="proc-reason" label="Catatan selisih (opsional)" hint="Wajib bila berat diterima ≠ terkumpul atau pulih+residu < diterima.">
              <Input id="proc-reason" value={reason} maxLength={240} onChange={(event) => setReason(event.target.value)} placeholder="mis. selisih timbangan 2 g" />
            </FormField>
          </div> : <p className="ui-field-hint flex items-center gap-2"><Badge tone="success">Selesai</Badge> Batch telah ditutup; hasil bersifat final dan append-only.</p>}

          {status === "OPEN" ? (
            <div className="grid gap-3 border-t border-[var(--color-border)] pt-4">
              <p className="ui-field-hint">Batch baru dibuat dan siap diproses. Klik untuk melanjutkan ke pencatatan massa diterima.</p>
              <button type="button" className="ui-button ui-button-primary w-fit" onClick={startProcessing} disabled={busy === "dispatch"}>
                {busy === "dispatch" ? <><span className="ui-spinner" aria-hidden="true" /> Memproses…</> : <><Icon name="recycle" size={16} /> Mulai proses batch</>}
              </button>
            </div>
          ) : status === "IN_TRANSIT" ? <form className="grid gap-3 border-t border-[var(--color-border)] pt-4" onSubmit={receive}>
            <FormField id="proc-received" label="Berat diterima (gram)" hint="Ditimbang saat diterima; selisih dengan berat terkumpul butuh catatan." required>
              <Input id="proc-received" inputMode="numeric" value={received} onChange={(event) => setReceived(event.target.value.replace(/[^0-9]/g, ""))} placeholder={detail.collected_weight_g ? String(detail.collected_weight_g) : "mis. 42"} />
            </FormField>
            <button type="submit" className="ui-button ui-button-primary w-fit" disabled={busy === "receive"}>{busy === "receive" ? <><span className="ui-spinner" aria-hidden="true" /> Mencatat…</> : <><Icon name="check" size={16} /> Catat penerimaan</>}</button>
          </form> : status === "RECEIVED" ? <form className="grid gap-3 border-t border-[var(--color-border)] pt-4" onSubmit={outcome}>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="proc-recovered" label="Berat pulih (gram)" hint="Massa material yang berhasil dipulihkan." required>
                <Input id="proc-recovered" inputMode="numeric" value={recovered} onChange={(event) => setRecovered(event.target.value.replace(/[^0-9]/g, ""))} placeholder="mis. 30" />
              </FormField>
              <FormField id="proc-residual" label="Residu (gram)" hint="Sisa tak pulih; pulih + residu ≤ diterima." required>
                <Input id="proc-residual" inputMode="numeric" value={residual} onChange={(event) => setResidual(event.target.value.replace(/[^0-9]/g, ""))} placeholder="mis. 12" />
              </FormField>
            </div>
            <button type="submit" className="ui-button ui-button-primary w-fit" disabled={busy === "outcome"}>{busy === "outcome" ? <><span className="ui-spinner" aria-hidden="true" /> Mencatat…</> : <><Icon name="recycle" size={16} /> Catat hasil pemulihan</>}</button>
          </form> : null}
        </div>}
      </div>
    </dialog>
  </>;
}
