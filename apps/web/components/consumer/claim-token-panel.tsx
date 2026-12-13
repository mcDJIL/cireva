"use client";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/card";
import { ApiError, claimApi } from "@/lib/claims/client";

type ConfirmData = { claim_id: string; status: "READY_FOR_DROPOFF"; token: string; qr_payload: string; token_expires_at: string; claim_expires_at: string; pending_points: number };

export function ClaimTokenPanel({ claimId, status }: { claimId: string; status: string }) {
  const [qr, setQr] = useState<ConfirmData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!qr) return;
    let alive = true;
    void import("qrcode").then((qrcode) => qrcode.toDataURL(qr.qr_payload, { width: 200, margin: 1, errorCorrectionLevel: "M" }))
      .then((url) => { if (alive) setSrc(url); })
      .catch(() => { if (alive) setSrc(null); });
    return () => { alive = false; };
  }, [qr]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (status !== "READY_FOR_DROPOFF") {
    return <p className="ui-field-hint">QR hanya tersedia untuk klaim berstatus siap setoran.</p>;
  }

  const reissue = async () => {
    setBusy(true);
    setError(null);
    try {
      setQr(await claimApi<ConfirmData>(`/api/v1/claims/${claimId}/reissue-token`, {
        method: "POST", headers: { "content-type": "application/json" }, body: "{}",
      }));
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti.");
    } finally {
      setBusy(false);
    }
  };

  const total = qr ? Math.max(0, Math.floor((Date.parse(qr.token_expires_at) - now) / 1000)) : 0;
  const expired = !!qr && total <= 0;

  return <div className="grid gap-4">
    {qr && src ? <div className="grid gap-3 justify-items-center rounded-[var(--radius-card)] border border-[var(--color-border)] p-5">
      <img src={src} width={200} height={200} alt="QR setoran berisi kode klaim" />
      <p className="font-heading text-sm font-bold">Tunjukkan QR ke petugas mitra</p>
      <Badge tone={expired ? "danger" : "success"}>{expired ? "QR kedaluwarsa — terbitkan ulang" : `Berlaku ${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`}</Badge>
      <div className="ui-actions w-full">
        <button type="button" onClick={reissue} disabled={busy} className="ui-button ui-button-secondary flex-1">{busy ? "Menerbitkan…" : "Terbitkan ulang QR"}</button>
        <button type="button" onClick={() => navigator.clipboard?.writeText(qr.token).catch(() => {})} className="ui-button ui-button-ghost">Salin kode</button>
      </div>
      <p className="ui-field-hint text-center">Estimasi poin tertunda: {qr.pending_points} · final setelah verifikasi fisik. QR lama otomatis dicabut.</p>
    </div> : null}
    {!qr ? <div className="grid gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-5">
      <p className="font-heading text-sm font-bold">QR tidak ditampilkan di halaman ini</p>
      <p className="ui-field-hint">Token mentah hanya dikirim sekali saat konfirmasi demi keamanan. Terbitkan QR baru untuk setoran; QR lama otomatis dicabut.</p>
      <button type="button" onClick={reissue} disabled={busy} className="ui-button ui-button-primary w-fit">{busy ? "Menerbitkan…" : "Terbitkan QR setoran"}</button>
    </div> : null}
    {error ? <p role="alert" className="ui-notice ui-tone-danger">{error}</p> : null}
  </div>;
}
