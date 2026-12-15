"use client";
import { useEffect, useState } from "react";
import { ApiError, claimApi } from "@/lib/claims/client";

type ConfirmData = { claim_id: string; status: "READY_FOR_DROPOFF"; token: string; qr_payload: string; token_expires_at: string; claim_expires_at: string; pending_points: number };

export function ClaimTokenPanel({ claimId, status }: { claimId: string; status: string }) {
  const [qr, setQr] = useState<ConfirmData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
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
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (status !== "READY_FOR_DROPOFF") {
    return <p className="rounded-[1.1rem] border border-dashed border-[#cfe0d7] bg-[#f8fbf9] px-4 py-4 text-xs leading-relaxed text-[#5c6b64]">QR hanya tersedia untuk klaim berstatus siap setoran.</p>;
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

  const total = qr && now !== null ? Math.max(0, Math.floor((Date.parse(qr.token_expires_at) - now) / 1000)) : 0;
  const expired = !!qr && now !== null && total <= 0;

  return <div className="grid gap-3">
    {qr && src ? <div className="animate-fade-up grid gap-3 justify-items-center rounded-[1.25rem] border border-[#b7e4d0] bg-[#f6fdf9] p-4 sm:p-5">
      <img src={src} width={200} height={200} alt="QR setoran berisi kode klaim" className="rounded-2xl border border-[#e2ece6] bg-white p-2 shadow-sm" />
      <p className="font-heading text-sm font-bold text-[#131b2e]">Tunjukkan QR ke petugas mitra</p>
      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${expired ? "bg-[#fff1f1] text-[#a82828]" : "bg-[#ecfdf5] text-[#006948]"}`}>
        <span className={`size-1.5 rounded-full ${expired ? "bg-[#a82828]" : "animate-pulse-soft bg-[#10b981]"}`} aria-hidden="true" />
        {expired ? "QR kedaluwarsa — terbitkan ulang" : `Berlaku ${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`}
      </span>
      <div className="flex w-full flex-wrap gap-2">
        <button type="button" onClick={reissue} disabled={busy} className="inline-flex min-h-10 flex-1 items-center justify-center rounded-full border border-[#cfe0d7] bg-white px-4 py-2 text-xs font-bold text-[#006948] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#10b981] hover:bg-[#ecfdf5] disabled:opacity-55">{busy ? "Menerbitkan…" : "Terbitkan ulang QR"}</button>
        <button type="button" onClick={() => navigator.clipboard?.writeText(qr.token).catch(() => {})} className="inline-flex min-h-10 items-center justify-center rounded-full px-4 py-2 text-xs font-semibold text-[#3d4a42] transition-colors hover:bg-[#f2f3ff]">Salin kode</button>
      </div>
      <p className="text-center text-[0.6875rem] leading-relaxed text-[#5c6b64]">Estimasi poin tertunda: {qr.pending_points} · final setelah verifikasi fisik. QR lama otomatis dicabut.</p>
    </div> : null}
    {!qr ? <div className="grid gap-3 rounded-[1.25rem] border border-[#e2ece6] bg-[#f8fbf9] p-4 sm:p-5">
      <p className="font-heading text-sm font-bold text-[#131b2e]">QR tidak ditampilkan di halaman ini</p>
      <p className="text-xs leading-relaxed text-[#5c6b64]">Token mentah hanya dikirim sekali saat konfirmasi demi keamanan. Terbitkan QR baru untuk setoran; QR lama otomatis dicabut.</p>
      <button type="button" onClick={reissue} disabled={busy} className="inline-flex min-h-11 w-fit items-center gap-2 rounded-full bg-[linear-gradient(100deg,#006948,#10b981)] px-5 py-2.5 text-sm font-bold text-white shadow-[0_14px_28px_-14px_rgba(0,105,72,0.9)] transition-all duration-300 hover:-translate-y-0.5 hover:brightness-105 disabled:opacity-55">{busy ? "Menerbitkan…" : "Terbitkan QR setoran"}</button>
    </div> : null}
    {error ? <p role="alert" className="rounded-xl bg-[#fff1f1] px-4 py-3 text-sm text-[#a82828]">{error}</p> : null}
  </div>;
}
