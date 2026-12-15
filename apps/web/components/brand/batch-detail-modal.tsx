"use client";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import { ApiError, claimApi } from "@/lib/claims/client";
import type { Database } from "@/lib/db/types";

export type BatchSummaryItem = {
  batch_id: string; material_category: string; status: string; item_count: number;
  collected_weight_g: number; received_weight_g: number | null; recovered_weight_g: number | null; residual_weight_g: number | null;
  receipt_difference_g: number | null; unaccounted_weight_g: number | null;
  first_collected_at: string; last_collected_at: string; is_demo: boolean;
};

type BatchDetail = BatchSummaryItem & {
  items: Array<{ claim_id: string; sku: string; collection_point: string; accepted_at: string; material_category: string; measured_weight_g: number; status: string }>;
  events: Array<{ event_type: "RECEIPT" | "OUTCOME"; recorded_at: string; received_weight_g: number | null; recovered_weight_g: number | null; residual_weight_g: number | null; has_reason: boolean }>;
};

const MATERIAL_LABEL: Record<string, string> = {
  GLASS: "Kaca", PET: "PET", HDPE: "HDPE", PP: "PP", PMMA: "Akrilik", ALUMINIUM: "Aluminium", MIXED: "Campuran", UNKNOWN: "Tidak dikenal",
};
const grams = (value: number | null | undefined) => value === null || value === undefined ? "—" : `${new Intl.NumberFormat("id-ID").format(value)} g`;
const wib = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));
const pct = (recovered: number | null, received: number | null) => recovered === null || received === null || received <= 0 ? null : Math.round((recovered / received) * 1000) / 10;

export function BatchDetailModal({ batches, csvHref }: { batches: BatchSummaryItem[]; csvHref: string }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(batches[0]?.batch_id ?? "");
  const [result, setResult] = useState<{ id: string; data?: BatchDetail; error?: string } | null>(null);
  const loading = open && !!selected && result?.id !== selected;
  const detail = result?.id === selected ? result.data ?? null : null;
  const error = result?.id === selected ? result.error ?? null : null;
  const active = batches.find((batch) => batch.batch_id === selected) ?? null;

  useEffect(() => {
    const dialog = document.getElementById("batch-detail-dialog") as HTMLDialogElement | null;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open || !selected || result?.id === selected) return;
    let alive = true;
    claimApi<BatchDetail>(`/api/v1/brand/batches/${selected}`)
      .then((data) => { if (alive) setResult({ id: selected, data }); })
      .catch((failure) => { if (alive) setResult({ id: selected, error: failure instanceof ApiError ? failure.message : "Data batch tidak dapat dimuat." }); });
    return () => { alive = false; };
  }, [open, selected, result]);

  const progress = active ? pct(active.recovered_weight_g, active.received_weight_g) : null;

  return <>
    <button type="button" onClick={() => setOpen(true)} disabled={batches.length === 0} className="ui-button ui-button-secondary" title={batches.length === 0 ? "Belum ada batch pada periode ini" : undefined}>
      <Icon name="box" size={16} /> Detail Batch
    </button>
    <dialog id="batch-detail-dialog" aria-label="Detail batch sirkulasi" className="batch-dialog"
      onClose={() => setOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <div className="grid gap-5 p-6 sm:p-8">
        <header className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid size-12 flex-none place-items-center rounded-[var(--radius-control)] bg-[var(--color-success-bg)] text-[var(--color-brand)]"><Icon name="recycle" size={22} /></span>
            <div><h2 className="text-xl">Detail Batch Sirkulasi</h2><p className="ui-field-hint">Rincian item, massa, dan status verifikasi per batch (periode terpilih).</p></div>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="ui-button ui-button-ghost ui-icon-button" aria-label="Tutup dialog"><Icon name="chevron" size={18} className="rotate-90" /></button>
        </header>

        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Pilih batch">
          {batches.map((batch) => <button key={batch.batch_id} type="button" role="tab" aria-selected={selected === batch.batch_id}
            onClick={() => setSelected(batch.batch_id)}
            className={`ui-button min-h-9 ${selected === batch.batch_id ? "ui-button-primary" : "ui-button-secondary"}`}>
            #{batch.batch_id.slice(0, 8)} · {MATERIAL_LABEL[batch.material_category] ?? batch.material_category}
          </button>)}
        </div>

        {!active ? <p className="ui-muted text-sm">Belum ada batch pada periode ini.</p> : <>
          {active.is_demo ? <Badge tone="demo">Data terverifikasi · brand scope terpilih</Badge> : null}
          <div className="grid gap-4 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-heading font-bold">#{active.batch_id.slice(0, 8)} — {MATERIAL_LABEL[active.material_category] ?? active.material_category}</p>
              <StatusChip kind="batch" status={active.status as Database["public"]["Enums"]["batch_status"]} />
            </div>
            <dl className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-[var(--radius-control)] bg-[var(--color-surface)] p-3"><dt className="ui-field-hint">Item diterima mitra</dt><dd className="text-lg font-bold tabular-nums">{active.item_count} <span className="text-xs font-semibold text-[var(--color-muted)]">Unit</span></dd></div>
              <div className="rounded-[var(--radius-control)] bg-[var(--color-surface)] p-3"><dt className="ui-field-hint">Massa terima</dt><dd className="text-lg font-bold text-[var(--color-brand)] tabular-nums">{grams(active.received_weight_g)}</dd></div>
              <div className="rounded-[var(--radius-control)] bg-[var(--color-surface)] p-3"><dt className="ui-field-hint">Dipulihkan (per batch)</dt><dd className="text-lg font-bold text-[var(--color-accent-end)] tabular-nums">{grams(active.recovered_weight_g)}</dd></div>
            </dl>
            <div className="grid gap-1">
              <div className="flex items-center justify-between gap-2 text-sm"><span className="ui-muted">Kemajuan pemulihan massa</span><span className="font-heading font-bold tabular-nums">{progress === null ? "N/A" : `${progress}%`}</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--color-border)]"><div className="h-full rounded-full bg-[var(--color-brand)]" style={{ width: `${progress ?? 0}%` }} /></div>
              {active.residual_weight_g ? <p className="ui-field-hint">Residu {grams(active.residual_weight_g)} · massa dipulihkan tercatat per batch, bukan per botol.</p> : <p className="ui-field-hint">Massa dipulihkan tercatat per batch, bukan per botol.</p>}
            </div>
          </div>

          {loading ? <p role="status" className="ui-badge ui-tone-warning w-fit">Memuat detail batch…</p> : null}
          {error ? <p role="alert" className="ui-notice ui-tone-danger">{error}</p> : null}
          {detail ? <div className="grid gap-3">
            <div className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4">
              <p className="flex items-center gap-2 font-heading text-sm font-bold"><Icon name="box" size={16} className="text-[var(--color-brand)]" /> Item batch ({detail.items.length})</p>
              <ul className="grid gap-1 text-sm">
                {detail.items.map((item) => <li key={item.claim_id} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] px-3 py-2">
                  <span className="font-semibold">{item.sku}</span>
                  <span className="ui-field-hint">{item.collection_point}</span>
                  <span className="tabular-nums">{item.measured_weight_g} g</span>
                  <StatusChip status={item.status as Database["public"]["Enums"]["claim_status"]} />
                </li>)}
              </ul>
            </div>
            <div className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4 text-sm">
              <p className="flex items-center gap-2 font-heading text-sm font-bold"><Icon name="pin" size={16} className="text-[var(--color-brand)]" /> Rentang setoran</p>
              <p className="ui-field-hint">{wib(detail.first_collected_at)} – {wib(detail.last_collected_at)} WIB</p>
              {detail.events.map((event) => <p key={event.event_type} className="ui-field-hint">
                {event.event_type === "RECEIPT" ? "Penerimaan pengolah" : "Hasil pemulihan"}: {event.event_type === "RECEIPT" ? grams(event.received_weight_g) : `${grams(event.recovered_weight_g)} · residu ${grams(event.residual_weight_g)}`}
                {event.has_reason ? " · dengan catatan selisih" : ""}
              </p>)}
              {detail.receipt_difference_g ? <p className="ui-field-hint text-[var(--color-warning)]">Selisih timbangan tercatat: {detail.receipt_difference_g} g.</p> : null}
            </div>
          </div> : null}
        </>}

        <div className="ui-actions border-t border-[var(--color-border)] pt-4">
          <a href={csvHref} className="ui-button ui-button-secondary"><Icon name="doc" size={16} /> Unduh Log (CSV)</a>
          <button type="button" onClick={() => setOpen(false)} className="ui-button ui-button-primary ml-auto">Tutup</button>
        </div>
      </div>
    </dialog>
  </>;
}
