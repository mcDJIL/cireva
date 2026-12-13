"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { FormField, Select } from "@/components/ui/form-field";
import { ApiError, claimApi } from "@/lib/claims/client";
import type { ReviewDetail } from "@/lib/claims/recognition";
import { MATERIAL_LABEL, wib } from "@/components/partner/labels";

const REASON_TEXT: Record<string, string> = {
  no_candidate: "Model tidak menemukan kandidat produk.",
  low_confidence: "Keyakinan model rendah; perlu pemeriksaan manual.",
  ambiguous_candidate: "Kandidat produk ambigu.",
  vision_unknown_item: "Objek tidak dikenali sebagai kemasan katalog.",
  manual_capture_requires_review: "Foto diunggah manual, bukan dari kamera.",
  vision_timeout: "Pengenalan melewati batas waktu.",
  vision_unavailable: "Layanan pengenalan tidak tersedia.",
  vision_evidence_unavailable: "Bukti foto tidak dapat dibaca model.",
  vision_invalid_evidence: "Bukti foto tidak valid.",
  vision_candidate_ineligible: "Kandidat tidak lagi memenuhi syarat katalog.",
};

type ReviewItem = { id: string; point_id: string; version: number; created_at: string; evidence: { image_id: string; capture_source: string; captured_at: string; url: string; expires_in: number } };
type CatalogOption = { id: string; sku: string; name: string; material_category: string };

export function ReviewWorkbench({ queue, catalog }: { queue: ReviewItem[]; catalog: CatalogOption[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState(queue[0]?.id ?? "");
  const [detail, setDetail] = useState<{ id: string; data?: ReviewDetail; error?: string } | null>(null);
  const [decision, setDecision] = useState<"APPROVE" | "REJECT">("APPROVE");
  const [productId, setProductId] = useState(catalog[0]?.id ?? "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  useEffect(() => {
    if (!selected) return;
    let alive = true;
    claimApi<ReviewDetail>(`/api/v1/reviews/${selected}`)
      .then((data) => { if (alive) setDetail({ id: selected, data }); })
      .catch((failure) => { if (alive) setDetail({ id: selected, error: failure instanceof ApiError ? failure.message : "Detail tinjauan tidak dapat dimuat." }); });
    return () => { alive = false; };
  }, [selected]);

  const current = detail?.id === selected ? detail : null;
  const loading = !!selected && current === null;
  const shown = current?.data ?? null;

  const submit = async () => {
    if (!shown) return;
    if (reason.trim().length < 1) { setNotice({ tone: "danger", text: "Tuliskan alasan keputusan (1–240 karakter)." }); return; }
    if (decision === "APPROVE" && !productId) { setNotice({ tone: "danger", text: "Pilih produk katalog yang memenuhi syarat untuk disetujui." }); return; }
    setBusy(true); setNotice(null);
    try {
      await claimApi(`/api/v1/reviews/${shown.claim_id}/decision`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(decision === "APPROVE" ? { decision, product_id: productId, reason: reason.trim() } : { decision, reason: reason.trim() }),
      });
      setNotice({ tone: "success", text: decision === "APPROVE" ? "Klaim disetujui ke konfirmasi konsumen (tanpa poin/QR)." : "Klaim ditolak; tanpa poin." });
      setReason("");
      setSelected("");
      router.refresh();
    } catch (failure) {
      setNotice({ tone: "danger", text: failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti." });
    } finally { setBusy(false); }
  };

  if (queue.length === 0) {
    return <div className="ui-state">
      <p className="ui-state-title">Antrean tinjauan kosong</p>
      <p className="ui-muted">Klaim dengan keyakinan rendah, objek tidak dikenal, atau foto manual akan muncul di sini untuk keputusan ADMIN.</p>
    </div>;
  }

  return <div className="brand-columns">
    <section className="ui-card grid content-start gap-4" aria-label="Antrean tinjauan manual">
      <div className="grid gap-1">
        <h2 className="text-lg">Antrean Tinjauan ({queue.length})</h2>
        <p className="ui-field-hint">Klaim berstatus REVIEW_REQUIRED terbaru. Pilih untuk meninjau bukti dan kandidat.</p>
      </div>
      <ul className="grid gap-2">
        {queue.map((item) => <li key={item.id}>
          <button type="button" onClick={() => { setSelected(item.id); setNotice(null); }} aria-current={selected === item.id ? "true" : undefined}
            className={`flex w-full items-center gap-3 rounded-[var(--radius-control)] border p-3 text-left ${selected === item.id ? "border-[var(--color-brand)] bg-[var(--color-success-bg)]" : "border-[var(--color-border)] hover:bg-[var(--color-surface-subtle)]"}`}>
            <span className="grid size-9 flex-none place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="eye" size={16} /></span>
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className="font-heading text-sm font-bold">#{item.id.slice(0, 8)}</span>
              <span className="ui-field-hint">{item.evidence.capture_source === "MANUAL_REVIEW" ? "Unggahan manual" : "Kamera"} · {wib(item.created_at)} WIB</span>
            </span>
            <Icon name="chevron" size={14} className="-rotate-90 text-[var(--color-muted)]" />
          </button>
        </li>)}
      </ul>
    </section>

    <section className="ui-card grid content-start gap-4" aria-label="Detail keputusan tinjauan">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg">Keputusan Manual</h2>
        <Badge tone="demo">Tanpa poin/QR di sini</Badge>
      </div>

      {notice ? <p role={notice.tone === "danger" ? "alert" : "status"} className={`ui-notice ui-tone-${notice.tone}`}>{notice.text}</p> : null}

      {loading ? <span className="ui-skeleton" aria-hidden="true" /> : !shown ? <div className="ui-state">
        <p className="ui-state-title">Pilih klaim dari antrean</p>
        <p className="ui-muted">{current?.error ?? "Detail bukti dan kandidat muncul setelah klaim dipilih."}</p>
      </div> : <div className="grid gap-4">
        <div className="grid gap-2">
          <div className="ui-table-region">
            <div className="grid place-items-center bg-[var(--color-surface-subtle)] p-3">
              {/* Short-lived scoped evidence URL from a signed request. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={shown.evidence.url} alt="Bukti foto klaim untuk tinjauan" width={260} height={260} className="max-h-64 w-auto rounded-[var(--radius-control)] object-contain" />
            </div>
          </div>
          <p className="ui-field-hint">Bukti privat · tautan berlaku {shown.evidence.expires_in} detik · diambil {wib(shown.evidence.captured_at)} WIB.</p>
        </div>

        <div className="grid gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] p-4">
          <p className="font-heading text-sm font-bold">Sinyal pengenalan</p>
          {shown.latest ? <>
            <p className="ui-field-hint">Sumber {shown.latest.source === "VISION_MODEL" ? "model visual" : "tinjauan manual"}{shown.latest.model_version ? ` · ${shown.latest.model_version}` : ""} · keputusan {shown.latest.decision}</p>
            {shown.latest.reasons.length > 0 ? <ul className="grid gap-1 text-sm">{shown.latest.reasons.map((reason) => <li key={reason} className="flex items-start gap-2"><Icon name="bolt" size={14} className="mt-0.5 flex-none text-[var(--color-warning)]" />{REASON_TEXT[reason] ?? reason}</li>)}</ul> : null}
            {shown.latest.candidates.length > 0 ? <ul className="grid gap-1 text-sm">{shown.latest.candidates.map((candidate) => <li key={candidate.product_id} className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] p-2">
              <span><strong className="font-heading">{candidate.name}</strong><span className="ui-field-hint block">{candidate.sku} · {MATERIAL_LABEL[candidate.material_category] ?? candidate.material_category}</span></span>
              <button type="button" className="ui-button ui-button-secondary min-h-8 !px-3 !py-1 text-xs" onClick={() => { setDecision("APPROVE"); setProductId(candidate.product_id); }}>Pilih</button>
            </li>)}</ul> : <p className="ui-field-hint">Tidak ada kandidat katalog; pilih produk secara manual di bawah.</p>}
          </> : <p className="ui-field-hint">Tidak ada hasil pengenalan tersimpan untuk klaim ini.</p>}
        </div>

        <div className="grid gap-3 border-t border-[var(--color-border)] pt-4">
          <FormField id="review-decision" label="Keputusan" hint="Persetujuan mengirim ke konfirmasi konsumen; poin final tetap setelah penerimaan fisik." required>
            <Select id="review-decision" value={decision} onChange={(event) => setDecision(event.target.value as "APPROVE" | "REJECT")}>
              <option value="APPROVE">Setujui ke konfirmasi konsumen</option>
              <option value="REJECT">Tolak klaim</option>
            </Select>
          </FormField>
          {decision === "APPROVE" ? <FormField id="review-product" label="Produk katalog" hint="Hanya SKU aktif dari brand aktif yang memenuhi syarat." required>
            <Select id="review-product" value={productId} onChange={(event) => setProductId(event.target.value)}>
              {catalog.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}
            </Select>
          </FormField> : null}
          <FormField id="review-reason" label="Alasan keputusan" hint="Wajib, 1–240 karakter. Disimpan pada catatan hasil pengenalan." required>
            <textarea id="review-reason" className="ui-control" rows={2} maxLength={240} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="mis. kandidat katalog diverifikasi manual" />
          </FormField>
          <button type="button" className={`ui-button ${decision === "APPROVE" ? "ui-button-primary" : "ui-button-danger"} w-fit`} onClick={submit} disabled={busy}>
            {busy ? <><span className="ui-spinner" aria-hidden="true" /> Menyimpan…</> : <><Icon name={decision === "APPROVE" ? "check" : "scale"} size={16} /> {decision === "APPROVE" ? "Setujui klaim" : "Tolak klaim"}</>}
          </button>
        </div>
      </div>}
    </section>
  </div>;
}