"use client";
import { useEffect, useRef, useState } from "react";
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
type Evidence = { id: string; url: string; expires_in: number };
type BatchDetail = PartnerBatchDetail & { evidence?: Evidence[] };

const OUTCOME_BANNERS: Record<string, { icon: Parameters<typeof Icon>[0]["name"]; title: string; description: string; className: string }> = {
  RECOVERED: { icon: "check", title: "Batch pulih penuh", description: "Seluruh massa diterima berhasil dipulihkan dan tercatat append-only.", className: "border-[var(--color-brand)]/40 bg-[var(--color-success-bg)] text-[var(--color-success)]" },
  PARTIALLY_RECOVERED: { icon: "scale", title: "Batch pulih sebagian", description: "Selisih massa diungkap jujur sebagai residu — bukan klaim pemulihan penuh.", className: "border-[var(--color-warning)]/40 bg-[var(--color-warning-bg)] text-[var(--color-warning)]" },
  NOT_RECOVERED: { icon: "close", title: "Tidak ada massa pulih", description: "Tidak ada material yang berhasil dipulihkan dari batch ini.", className: "border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] text-[var(--color-danger)]" },
};

export function ProcessingPanel({ batchId, initialStatus, onClose }: Props) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState(initialStatus);
  const [detail, setDetail] = useState<BatchDetail | null>(null);
  const [reload, setReload] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busy, setBusy] = useState<null | "evidence" | "outcome">(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [recovered, setRecovered] = useState("");
  const [residual, setResidual] = useState("");
  const [reason, setReason] = useState("");
  const [evidenceId, setEvidenceId] = useState<string | null>(null);
  const [brokenEvidence, setBrokenEvidence] = useState<Set<string>>(() => new Set());
  const [fresh, setFresh] = useState(false);

  const final = ["RECOVERED", "PARTIALLY_RECOVERED", "NOT_RECOVERED"].includes(status);
  const recordable = status === "RECEIVED";

  // Fetch only while the dialog is open: detail includes short-lived private
  // signed evidence URLs, so every open must refresh them.
  useEffect(() => {
    if (!dialogOpen) return;
    let alive = true;
    claimApi<BatchDetail>(`/api/v1/partner/processing/batches/${batchId}`)
      .then((data) => { if (alive) { setDetail(data); setBrokenEvidence(new Set()); setFresh(true); } })
      .catch(() => { if (alive) setDetail(null); });
    return () => { alive = false; };
  }, [batchId, status, reload, dialogOpen]);

  // Fresh signed evidence URLs are fetched on every open; stale previews stay hidden meanwhile.
  const openDialog = () => { setFresh(false); setBrokenEvidence(new Set()); setDialogOpen(true); };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (dialogOpen && !dialog.open) dialog.showModal();
    if (!dialogOpen && dialog.open) dialog.close();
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
  const banner = final ? OUTCOME_BANNERS[status] : null;
  const stats = detail ? [
    { label: "Terkumpul", value: grams(detail.collected_weight_g) },
    { label: "Diterima", value: grams(detail.received_weight_g) },
    { label: "Dipulihkan", value: grams(detail.recovered_weight_g) },
    { label: "Residu", value: grams(detail.residual_weight_g) },
  ] : [];

  return <>
    <button type="button" onClick={openDialog} className="ui-button ui-button-secondary min-h-9">
      {final ? <><Icon name="eye" size={15} /> Lihat hasil</> : recordable ? <><Icon name="recycle" size={15} /> Catat hasil</> : <><Icon name="box" size={15} /> Detail batch</>}
    </button>
    <dialog ref={dialogRef} aria-label={final ? "Hasil pengolahan batch" : "Catat hasil pemulihan batch"} className="batch-dialog"
      onClose={() => { setDialogOpen(false); onClose?.(); }}
      onClick={(event) => { if (event.target === event.currentTarget) setDialogOpen(false); }}>
      <div className="grid gap-0">
        <header className="relative overflow-hidden bg-[linear-gradient(135deg,#006948_0%,#004f35_48%,#003826_100%)] px-6 pt-5 pb-6 text-[#f5fff7] sm:px-8 sm:pt-6">
          <div className="pointer-events-none absolute -top-20 -right-12 size-52 rounded-full bg-[#10b9812e] blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-16 -left-8 size-40 rounded-full bg-[#fbbf2414] blur-3xl" aria-hidden="true" />
          <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
            <div className="grid min-w-0 gap-1.5">
              <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.625rem] font-bold tracking-[0.14em] text-[#85f8c4] uppercase backdrop-blur">
                <span className="size-1.5 rounded-full bg-[#85f8c4]" aria-hidden="true" /> Pengolahan · #{batchId.slice(0, 8)}
              </span>
              <h2 className="font-heading text-xl leading-tight font-extrabold text-white">{final ? "Hasil Pengolahan" : "Catat Hasil Recovery"}</h2>
              <p className="text-xs leading-relaxed text-[#c7e6d8]">{final ? "Ringkasan massa pemulihan yang tercatat append-only untuk batch ini." : "Timbang hasil aktual, unggah bukti foto privat, dan jelaskan selisih massa."}</p>
            </div>
            <div className="flex items-center gap-2">
              <StatusChip kind="batch" status={status} />
              <button type="button" onClick={() => setDialogOpen(false)} className="ui-button ui-button-ghost ui-icon-button text-white" aria-label="Tutup dialog"><Icon name="close" size={16} /></button>
            </div>
          </div>
        </header>

        <div className="grid gap-5 px-6 py-6 sm:px-8 sm:py-8">
          {error ? <p role="alert" className="ui-notice ui-tone-danger">{error}</p> : null}
          {notice ? <p className="ui-notice ui-tone-success">{notice}</p> : null}

          {!detail ? <span className="ui-skeleton" aria-hidden="true" /> : <div className="grid gap-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {stats.map((item) => <div key={item.label} className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3">
                <p className="ui-field-hint">{item.label}</p>
                <p className="font-heading text-sm font-bold tabular-nums">{item.value}</p>
              </div>)}
            </div>
            <p className="ui-field-hint">{MATERIAL_LABEL[detail.material_category] ?? detail.material_category} · {detail.items.length} unit · {progress !== null ? `laju pemulihan ${progress}% (per batch)` : "hasil belum final"}. Pemulihan dihitung dari massa batch — bukan bukti tiap botol pulih.</p>

            {banner ? <>
              <div className={`flex items-start gap-3 rounded-[var(--radius-card)] border p-4 ${banner.className}`}>
                <Icon name={banner.icon} size={20} className="mt-0.5 flex-none" />
                <div className="grid gap-0.5">
                  <p className="font-heading text-sm font-bold">{banner.title}</p>
                  <p className="text-xs leading-relaxed opacity-90">{banner.description}</p>
                </div>
                <span className="ml-auto hidden font-heading text-2xl font-extrabold tabular-nums sm:block">{progress ?? 0}%</span>
              </div>
              <div className="grid gap-1.5">
                <div className="flex items-center justify-between gap-2 text-sm"><span className="ui-muted">Laju pemulihan massa</span><span className="font-heading font-bold tabular-nums">{progress === null ? "N/A" : `${progress}%`}</span></div>
                <div className="h-2.5 overflow-hidden rounded-full bg-[var(--color-border)]">
                  <div className="h-full rounded-full bg-[linear-gradient(90deg,var(--color-brand),#10b981)] transition-[width] duration-700" style={{ width: `${progress ?? 0}%` }} />
                </div>
              </div>
            </> : null}

            {recordable ? <form className="grid gap-4" onSubmit={outcome}>
              <div className="grid gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-2 font-heading text-sm font-bold"><Icon name="doc" size={16} className="text-[var(--color-brand)]" /> Bukti foto (privat)</p>
                  {evidenceId ? <Badge tone="success">Bukti siap</Badge> : null}
                </div>
                <p className="ui-field-hint">Wajib untuk hasil pemulihan. Hanya WebP/JPEG/PNG ≤5 MB; disimpan privat ter-scope batch ini.</p>
                <input type="file" accept="image/jpeg,image/png,image/webp" className="ui-control" aria-label="Unggah bukti foto hasil pemulihan"
                  onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadEvidence(file); event.target.value = ""; }} disabled={busy === "evidence"} />
                {busy === "evidence" ? <p className="ui-field-hint">Mengunggah bukti…</p> : null}
                <FormField id="proc-reason" label="Catatan selisih (opsional)" hint="Wajib bila pulih + residu < diterima.">
                  <Input id="proc-reason" value={reason} maxLength={240} onChange={(event) => setReason(event.target.value)} placeholder="mis. residu kemasan campuran 12 g" />
                </FormField>
              </div>
              <div className="grid gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4 sm:grid-cols-2">
                <FormField id="proc-recovered" label="Berat pulih (gram)" hint="Massa material yang berhasil dipulihkan." required>
                  <Input id="proc-recovered" inputMode="numeric" value={recovered} onChange={(event) => setRecovered(event.target.value.replace(/[^0-9]/g, ""))} placeholder="mis. 30" />
                </FormField>
                <FormField id="proc-residual" label="Residu (gram)" hint="Sisa tak pulih; pulih + residu ≤ diterima." required>
                  <Input id="proc-residual" inputMode="numeric" value={residual} onChange={(event) => setResidual(event.target.value.replace(/[^0-9]/g, ""))} placeholder="mis. 12" />
                </FormField>
                <div className="sm:col-span-2">
                  <button type="submit" className="ui-button ui-button-primary w-full sm:w-fit" disabled={busy === "outcome"}>
                    {busy === "outcome" ? <><span className="ui-spinner" aria-hidden="true" /> Mencatat…</> : <><Icon name="recycle" size={16} /> Catat hasil pemulihan</>}
                  </button>
                </div>
              </div>
            </form> : null}

            {detail.events.length > 0 ? <div className="grid gap-2">
              <p className="font-heading text-sm font-bold">Riwayat pencatatan</p>
              <ul className="grid gap-2">
                {detail.events.map((event) => <li key={event.id} className="flex items-start gap-3 rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 text-sm">
                  <span className="grid size-8 flex-none place-items-center rounded-full bg-[var(--color-success-bg)] text-[var(--color-brand)]">
                    <Icon name={event.event_type === "RECEIPT" ? "box" : "recycle"} size={15} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold">{event.event_type === "RECEIPT" ? "Penerimaan batch" : "Hasil pemulihan"}</span>
                    <span className="ui-field-hint block">
                      {event.event_type === "RECEIPT" ? `Diterima ${grams(event.received_weight_g)}` : `Pulih ${grams(event.recovered_weight_g)} · residu ${grams(event.residual_weight_g)}`}
                      {event.has_reason ? " · ada catatan selisih" : ""}
                    </span>
                    <span className="ui-field-hint block">{wib(event.recorded_at)} WIB</span>
                  </span>
                </li>)}
              </ul>
            </div> : null}

            {fresh && detail?.evidence && detail.evidence.length > 0 ? <div className="grid gap-2">
              <p className="font-heading text-sm font-bold">Bukti foto pemulihan</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {detail.evidence.map((image) => <a key={image.id} href={brokenEvidence.has(image.id) ? undefined : image.url} target="_blank" rel="noreferrer" aria-disabled={brokenEvidence.has(image.id)}
                  className="overflow-hidden rounded-[var(--radius-control)] border border-[var(--color-border)]">
                  {brokenEvidence.has(image.id) ? <span className="grid aspect-[4/3] w-full place-items-center bg-[var(--color-surface-subtle)] p-2 text-center ui-field-hint">Pratinjau kedaluwarsa — tutup dan buka lagi untuk memuat ulang.</span>
                    : <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={image.url} alt={`Bukti foto batch #${batchId.slice(0, 8)}`} className="aspect-[4/3] w-full object-cover transition-transform duration-300 hover:scale-105" loading="lazy"
                        onError={() => setBrokenEvidence((current) => { const next = new Set(current); next.add(image.id); return next; })} />
                    </>}
                </a>)}
              </div>
              <p className="ui-field-hint">URL privat berlaku {detail.evidence[0]?.expires_in ?? 600} detik; hanya pihak pengolah yang berwenang.</p>
            </div> : null}

            {final ? <p className="ui-field-hint flex items-start gap-2"><Icon name="scale" size={15} className="mt-0.5 flex-none text-[var(--color-brand)]" /> Hasil bersifat final dan append-only. Status item tidak otomatis menjadi pulih saat batch pulih sebagian.</p> : null}
          </div>}
        </div>
      </div>
    </dialog>
  </>;
}
