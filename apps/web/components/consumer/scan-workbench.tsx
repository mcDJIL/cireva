"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Icon } from "@/components/public/icon";
import { StatusChip } from "@/components/ui/status-chip";
import { ApiError, claimApi } from "@/lib/claims/client";
import { IconTile, Panel } from "./ui";

type Point = { id: string; name: string; address: string };
type Candidate = { product_id: string; name: string; material_category: string; confidence: string | null };
type IdentifyData = { claim_id: string; status: "AWAITING_CONFIRMATION" | "REVIEW_REQUIRED" | "DISCARDED"; candidates: Candidate[]; source: string; reasons: string[] };
type ConfirmData = { claim_id: string; status: "READY_FOR_DROPOFF"; token: string; qr_payload: string; token_expires_at: string; claim_expires_at: string; pending_points: number };

const REASON_TEXT: Record<string, string> = {
  manual_capture_requires_review: "Foto unggahan ditinjau petugas sebelum konfirmasi.",
  vision_low_confidence: "Keyakinan model rendah; ditinjau petugas.",
  vision_unknown_object: "Objek tidak dikenali; ditinjau petugas.",
  vision_provider_error: "Layanan pengenalan gagal; ditinjau petugas.",
  vision_timeout: "Pengenalan melewati batas waktu; ditinjau petugas.",
  vision_evidence_unavailable: "Bukti foto tidak dapat dibaca; ditinjau petugas.",
  vision_invalid_evidence: "Foto tidak valid; ditinjau petugas.",
  vision_catalog_unavailable: "Katalog sementara tidak tersedia; ditinjau petugas.",
  vision_catalog_empty: "Katalog aktif kosong; ditinjau petugas.",
  vision_candidate_ineligible: "Kandidat tidak memenuhi syarat; ditinjau petugas.",
  vision_unavailable: "Layanan pengenalan tidak tersedia; ditinjau petugas.",
  reviewer_approved: "Disetujui pemeriksa manual.",
};
const MATERIAL_LABEL: Record<string, string> = {
  GLASS: "Kaca", PET: "PET", HDPE: "HDPE", PP: "PP", PMMA: "Akrilik", ALUMINIUM: "Aluminium", MIXED: "Campuran", UNKNOWN: "Tidak dikenal",
};
const MATERIALS = ["Kaca", "PET/HDPE", "Akrilik", "Aluminium", "PP"] as const;

function useCountdown(target: string | null) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (!target || now === null) return null;
  const total = Math.max(0, Math.floor((Date.parse(target) - now) / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function QrImage({ payload }: { payload: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void import("qrcode").then((qrcode) => qrcode.toDataURL(payload, { width: 200, margin: 1, errorCorrectionLevel: "M" }))
      .then((url) => { if (alive) setSrc(url); })
      .catch(() => { if (alive) setSrc(null); });
    return () => { alive = false; };
  }, [payload]);
  return src
    ? <img src={src} width={200} height={200} alt="QR setoran berisi kode klaim" className="rounded-2xl border border-[#e2ece6] bg-white p-2 shadow-sm" />
    : <span className="rounded-full bg-[#fffbeb] px-3 py-1 text-xs font-semibold text-[#b15f00]">QR tidak dapat dirender — gunakan kode manual.</span>;
}

const STEPS = [
  { no: "01", title: "Bersihkan wadah", body: "Bilas sisa cairan skincare & keringkan botol dari residu.", icon: "leaf" as const, tone: "bg-[#ecfdf5] text-[#006948]" },
  { no: "02", title: "Pindai kemasan", body: "AI menyarankan kandidat produk dari katalog produk.", icon: "scan" as const, tone: "bg-[#fffbeb] text-[#b15f00]" },
  { no: "03", title: "Setor ke mitra", body: "Tunjukkan QR ke petugas; poin final setelah timbangan.", icon: "qr" as const, tone: "bg-[#eff6ff] text-[#075985]" },
];

export function ScanWorkbench({ points }: { points: Point[] }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [camera, setCamera] = useState<"idle" | "starting" | "ready" | "denied" | "unavailable">("idle");
  const [preview, setPreview] = useState<{ url: string; source: "CAMERA" | "MANUAL_REVIEW"; blob: Blob } | null>(null);
  const [pointId, setPointId] = useState(points[0]?.id ?? "");
  const [busy, setBusy] = useState<null | "upload" | "identify" | "confirm" | "reissue">(null);
  const [error, setError] = useState<string | null>(null);
  const [claimId, setClaimId] = useState<string | null>(null);
  const [identify, setIdentify] = useState<IdentifyData | null>(null);
  const [qr, setQr] = useState<ConfirmData | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const countdown = useCountdown(qr?.token_expires_at ?? null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);
  useEffect(() => stopCamera, [stopCamera]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialogOpen && dialog && !dialog.open) dialog.showModal();
    if (!dialogOpen && dialog?.open) dialog.close();
  }, [dialogOpen]);

  const startCamera = async () => {
    setError(null);
    setCamera("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCamera("ready");
    } catch (failure) {
      setCamera(failure instanceof DOMException && failure.name === "NotAllowedError" ? "denied" : "unavailable");
    }
  };

  const captureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (blob) {
        setPreview({ url: URL.createObjectURL(blob), source: "CAMERA", blob });
        stopCamera();
        setCamera("idle");
      }
    }, "image/jpeg", 0.9);
  };

  const pickFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) setPreview({ url: URL.createObjectURL(file), source: "MANUAL_REVIEW", blob: file });
    event.target.value = "";
  };

  const reset = () => {
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
    setClaimId(null);
    setIdentify(null);
    setQr(null);
    setError(null);
    setDialogOpen(false);
  };

  const submit = async () => {
    if (!preview || !pointId) return;
    setBusy("upload");
    setError(null);
    try {
      // Use the captured Blob directly: fetching the blob: preview URL is blocked by CSP connect-src.
      const file = preview.blob;
      const form = new FormData();
      form.append("point_id", pointId);
      form.append("capture_source", preview.source);
      form.append("image", new File([file], "kemasan.jpg", { type: file.type || "image/jpeg" }));
      const created = await claimApi<{ id: string }>("/api/v1/claims", { method: "POST", body: form });
      setClaimId(created.id);
      setBusy("identify");
      setIdentify(await claimApi<IdentifyData>(`/api/v1/claims/${created.id}/identify`, {
        method: "POST", headers: { "content-type": "application/json" }, body: "{}",
      }));
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti.");
    } finally {
      setBusy(null);
    }
  };

  const confirm = async () => {
    const candidate = identify?.candidates[0];
    if (!claimId || !candidate) return;
    setBusy("confirm");
    setError(null);
    try {
      setQr(await claimApi<ConfirmData>(`/api/v1/claims/${claimId}/confirm`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ candidate_id: candidate.product_id }),
      }));
      setDialogOpen(false);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti.");
    } finally {
      setBusy(null);
    }
  };

  const reissue = async () => {
    if (!claimId) return;
    setBusy("reissue");
    setError(null);
    try {
      setQr(await claimApi<ConfirmData>(`/api/v1/claims/${claimId}/reissue-token`, {
        method: "POST", headers: { "content-type": "application/json" }, body: "{}",
      }));
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti.");
    } finally {
      setBusy(null);
    }
  };

  const point = points.find((item) => item.id === pointId);
  const candidate = identify?.candidates[0] ?? null;
  const ready = !!qr;
  const reviewReasons = identify?.reasons.map((reason) => REASON_TEXT[reason] ?? "Ditinjau petugas manual.") ?? [];
  const stateLabel = ready ? "Siap setoran" : busy ? "Memproses…" : camera === "ready" ? "Kamera aktif" : "Siap pindai";

  return (
    <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[1.35fr_0.95fr] xl:items-start">
      <div className="grid min-w-0 gap-5">
        <Panel className="animate-fade-up grid gap-4 p-4 sm:p-6">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <IconTile icon="scan" tone="emerald" size="lg" />
              <div className="min-w-0">
                <h2 className="font-heading text-base font-bold text-[#131b2e] sm:text-lg">Kamera Pemindai</h2>
                <p className="text-xs leading-relaxed text-[#5c6b64]">AI menyarankan kandidat produk; verifikasi fisik mitra menentukan poin final.</p>
              </div>
            </div>
            <span className={`inline-flex flex-none items-center gap-1.5 rounded-full px-3 py-1 text-[0.6875rem] font-bold ${ready ? "bg-[#ecfdf5] text-[#006948]" : busy ? "bg-[#fffbeb] text-[#b15f00]" : "bg-[#ecfdf5] text-[#006948]"}`}>
              <span className={`size-1.5 rounded-full ${busy ? "animate-pulse-soft bg-[#f59e0b]" : "bg-[#10b981]"}`} aria-hidden="true" />
              {stateLabel}
            </span>
          </header>

          <div className="scan-viewport min-h-[19rem] sm:min-h-[24rem]" data-state={camera}>
            <span className="corner tl" aria-hidden="true" /><span className="corner tr" aria-hidden="true" /><span className="corner bl" aria-hidden="true" /><span className="corner br" aria-hidden="true" />
            <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(22rem_14rem_at_50%_18%,#10b9812e,transparent_70%)]" aria-hidden="true" />
            {preview
              ? <img src={preview.url} alt="Pratinjau foto kemasan" className="scan-media" />
              : <video ref={videoRef} playsInline muted className={camera === "ready" ? "scan-media" : "hidden"} />}
            {camera !== "ready" && !preview ? <div className="relative z-10 grid max-w-xs place-items-center gap-3 p-6 text-center">
              <span className="grid size-16 place-items-center rounded-full border border-dashed border-[#85f8c466] bg-[#10b9811a] text-[#85f8c4]">
                <Icon name="scan" size={26} />
              </span>
              <p className="text-sm leading-relaxed text-[var(--color-on-dark)]">{camera === "denied"
                ? "Izin kamera ditolak. Aktifkan izin di pengaturan peramban, atau unggah foto."
                : camera === "unavailable" ? "Kamera tidak tersedia di perangkat ini. Unggah foto sebagai alternatif."
                  : "Arahkan kemasan kosmetik ke kamera atau unggah foto wadah."}</p>
              {camera === "denied" || camera === "unavailable" ? <button type="button" onClick={startCamera} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-white/20">Coba kamera lagi</button> : null}
            </div> : null}
            {camera === "ready" ? <span className="animate-scan-line pointer-events-none absolute inset-x-6 h-px bg-[linear-gradient(90deg,transparent,#85f8c4,transparent)]" aria-hidden="true" /> : null}
            {camera === "starting" ? <p className="relative z-10 grid place-items-center p-8 text-sm text-[#95d3ba]">Memulai kamera…</p> : null}
            {preview ? <span className="absolute top-3 left-1/2 z-10 -translate-x-1/2 rounded-full border border-[#85f8c455] bg-[#02150dcc] px-3 py-1 text-[0.625rem] font-bold tracking-[0.1em] text-[#85f8c4] uppercase backdrop-blur">Foto siap dianalisis</span> : null}
            {busy ? <p role="status" className="absolute inset-x-0 bottom-3 z-10 mx-auto w-fit rounded-full bg-[#fffbeb] px-3 py-1 text-xs font-bold text-[#b15f00] shadow">{busy === "upload" ? "Mengunggah foto…" : busy === "identify" ? "Mengenali kemasan…" : "Menyiapkan QR…"}</p> : null}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {camera === "ready"
              ? <button type="button" onClick={captureFrame} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[linear-gradient(100deg,#006948,#10b981)] px-4 py-2.5 text-sm font-bold text-white shadow-[0_12px_24px_-12px_rgba(0,105,72,0.8)] transition-all duration-300 hover:-translate-y-0.5 hover:brightness-105 sm:flex-none">
                  <Icon name="scan" size={16} /> Ambil Foto
                </button>
              : <button type="button" onClick={startCamera} disabled={!!preview || busy !== null} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[linear-gradient(100deg,#006948,#10b981)] px-4 py-2.5 text-sm font-bold text-white shadow-[0_12px_24px_-12px_rgba(0,105,72,0.8)] transition-all duration-300 hover:-translate-y-0.5 hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none">
                  <Icon name="scan" size={16} /> Aktifkan Kamera
                </button>}
            <label className={`inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-[#cfe0d7] bg-white px-4 py-2.5 text-sm font-bold text-[#006948] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#10b981] hover:bg-[#ecfdf5] sm:flex-none ${busy ? "pointer-events-none opacity-60" : ""}`}>
              <Icon name="box" size={16} /> Unggah Foto
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pickFile} disabled={busy !== null} />
            </label>
            {preview ? <button type="button" onClick={reset} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold text-[#3d4a42] transition-colors hover:bg-[#f2f3ff]">Pindai ulang</button> : null}
          </div>

          <div className="grid gap-2 rounded-[1.1rem] border border-[#e2ece6] bg-[#f8fbf9] p-3.5">
            <label htmlFor="point" className="flex items-center gap-2 font-heading text-xs font-bold text-[#131b2e]">
              <Icon name="pin" size={15} className="text-[#006948]" /> Titik setoran mitra
            </label>
            <select id="point" className="ui-control !min-h-11 !rounded-xl !border-[#cfe0d7] !bg-white !text-sm" value={pointId} onChange={(event) => setPointId(event.target.value)}>
              {points.length === 0 ? <option value="">Tidak ada titik aktif</option> : null}
              {points.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.address}</option>)}
            </select>
            <p className="text-[0.6875rem] leading-relaxed text-[#5c6b64]">{point ? `${point.name} — ${point.address}` : "Titik pengumpulan mitra."}</p>
          </div>

          {error && !dialogOpen ? <p role="alert" className="rounded-xl bg-[#fff1f1] px-4 py-3 text-sm text-[#a82828]">{error}</p> : null}
          {preview && !identify && !qr ? (
            <button type="button" onClick={submit} disabled={busy !== null || !pointId} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(100deg,#006948,#10b981)] px-5 py-3 text-sm font-bold text-white shadow-[0_14px_28px_-14px_rgba(0,105,72,0.9)] transition-all duration-300 hover:-translate-y-0.5 hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-55">
              {busy ? <><span className="ui-spinner" aria-hidden="true" /> Memproses…</> : <><Icon name="spark" size={16} /> Kirim & Kenali Kemasan</>}
            </button>
          ) : null}
        </Panel>

        <Panel className="animate-fade-up delay-100 grid gap-3 p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <IconTile icon="recycle" tone="mint" />
            <div>
              <h2 className="font-heading text-sm font-bold text-[#131b2e]">Material yang didukung</h2>
              <p className="text-xs text-[#5c6b64]">Kategori contoh mengikuti katalog produk; kecocokan akhir diverifikasi mitra lewat ceklis fisik.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {MATERIALS.map((material) => (
              <span key={material} className="inline-flex items-center gap-1.5 rounded-full border border-[#d7e8df] bg-[#f8fbf9] px-3 py-1.5 text-xs font-semibold text-[#3d4a42] transition-colors duration-300 hover:border-[#10b981] hover:bg-[#ecfdf5]">
                <span className="size-1.5 rounded-full bg-[#10b981]" aria-hidden="true" /> {material}
              </span>
            ))}
          </div>
        </Panel>

        <Panel className="animate-fade-up delay-200 grid gap-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <IconTile icon="spark" tone="gold" />
              <h2 className="font-heading text-sm font-bold text-[#131b2e]">3 Langkah Praktis Pemindaian</h2>
            </div>
            <span className="rounded-full bg-[#ecfdf5] px-2.5 py-1 text-[0.625rem] font-bold tracking-[0.1em] text-[#006948] uppercase">Panduan lengkap</span>
          </div>
          <ol className="grid gap-3 sm:grid-cols-3">
            {STEPS.map((step) => (
              <li key={step.no} className="group rounded-[1.1rem] border border-[#e2ece6] bg-[#fbfdfc] p-3.5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#10b98166] hover:bg-white hover:shadow-[0_12px_24px_-18px_rgba(2,21,13,0.4)]">
                <div className="flex items-center gap-2">
                  <span className={`grid size-8 flex-none place-items-center rounded-xl ${step.tone}`} aria-hidden="true"><Icon name={step.icon} size={15} /></span>
                  <span className="font-heading text-[0.625rem] font-bold tracking-[0.14em] text-[#5c6b64]">{step.no}</span>
                </div>
                <p className="mt-2 font-heading text-sm font-bold text-[#131b2e]">{step.title}</p>
                <p className="mt-1 text-[0.6875rem] leading-relaxed text-[#5c6b64]">{step.body}</p>
              </li>
            ))}
          </ol>
        </Panel>
      </div>

      <div className="grid min-w-0 gap-5">
        <Panel className="animate-fade-up delay-100 grid gap-4 p-4 sm:p-5" aria-live="polite">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <IconTile icon="eye" tone="emerald" size="lg" />
              <div className="min-w-0">
                <h2 className="font-heading text-base font-bold text-[#131b2e] sm:text-lg">Hasil Deteksi</h2>
                <p className="text-xs text-[#5c6b64]">Saran AI · bukan bukti bahan atau berat</p>
              </div>
            </div>
            {qr ? <span className="rounded-full bg-[#ecfdf5] px-3 py-1 text-[0.6875rem] font-bold text-[#006948]">Siap setor</span>
              : identify?.status === "AWAITING_CONFIRMATION" ? <span className="rounded-full bg-[#fffbeb] px-3 py-1 text-[0.6875rem] font-bold text-[#b15f00]">Kandidat siap</span>
                : identify?.status === "REVIEW_REQUIRED" ? <span className="rounded-full bg-[#fffbeb] px-3 py-1 text-[0.6875rem] font-bold text-[#b15f00]">Perlu tinjauan</span>
                  : identify?.status === "DISCARDED" ? <span className="rounded-full bg-[#fff1f1] px-3 py-1 text-[0.6875rem] font-bold text-[#a82828]">Tidak dikenali</span>
                    : <span className="rounded-full bg-[#f2f3ff] px-3 py-1 text-[0.6875rem] font-bold text-[#3d4a42]">Menunggu scan</span>}
          </header>

          {!identify && !qr ? (
            <div className="grid justify-items-center gap-2.5 rounded-[1.25rem] border border-dashed border-[#cfe0d7] bg-[#f8fbf9] px-4 py-7 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-[#ecfdf5] text-[#006948]" aria-hidden="true"><Icon name="box" size={22} /></span>
              <p className="font-heading text-sm font-bold text-[#131b2e]">Belum ada kemasan terdeteksi</p>
              <p className="max-w-xs text-xs leading-relaxed text-[#5c6b64]">Aktifkan kamera atau unggah foto wadah untuk memulai analisis. Saran AI tetap perlu konfirmasi dan verifikasi fisik mitra.</p>
            </div>
          ) : null}

          {candidate ? (
            <div className="animate-fade-up grid gap-3 rounded-[1.25rem] border border-[#b7e4d0] bg-[linear-gradient(160deg,#f6fdf9,#ecfdf5)] p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-11 flex-none place-items-center rounded-2xl bg-[#006948] text-white" aria-hidden="true"><Icon name="box" size={20} /></span>
                  <div className="min-w-0">
                    <p className="text-[0.625rem] font-bold tracking-[0.14em] text-[#006948] uppercase">Kandidat produk</p>
                    <p className="mt-0.5 font-heading text-sm font-bold break-words text-[#131b2e]">{candidate.name}</p>
                  </div>
                </div>
                <span className="flex-none rounded-full border border-[#b7e4d0] bg-white px-2.5 py-1 text-[0.6875rem] font-bold text-[#006948]">{MATERIAL_LABEL[candidate.material_category] ?? candidate.material_category}</span>
              </div>
              <p className="text-[0.6875rem] leading-relaxed text-[#3d4a42]">Kandidat saran AI{identify?.source === "MANUAL_REVIEW" ? " dari tinjauan petugas" : ""}; bukan bukti bahan atau berat. Berat aktual ditimbang mitra saat penerimaan fisik.</p>
            </div>
          ) : null}

          {identify?.status === "REVIEW_REQUIRED" ? (
            <div className="grid gap-2 rounded-[1.25rem] border border-[#fcd34d] bg-[linear-gradient(160deg,#fffbeb,#fef3c7)] p-4">
              <p className="flex items-center gap-2 font-heading text-sm font-bold text-[#b15f00]"><Icon name="eye" size={16} /> Perlu tinjauan manual</p>
              {reviewReasons.map((reason, index) => <p key={index} className="text-xs leading-relaxed text-[#7a4a08]">{reason}</p>)}
              <p className="text-[0.6875rem] leading-relaxed text-[#7a4a08]">Pantau status di Riwayat; petugas akan menyetujui atau menolak kandidat.</p>
            </div>
          ) : null}

          {identify?.status === "DISCARDED" ? (
            <div className="animate-fade-up grid gap-2 rounded-[1.25rem] border border-[#fecaca] bg-[linear-gradient(160deg,#fff5f5,#fff1f1)] p-4">
              <p className="flex items-center gap-2 font-heading text-sm font-bold text-[#a82828]"><Icon name="scan" size={16} /> Produk belum teridentifikasi</p>
              <p className="text-xs leading-relaxed text-[#7a2e2e]">Hasil scan ini tidak disimpan — tidak masuk riwayat dan tidak diproses petugas. Pastikan kemasan bersih, terang, dan terlihat utuh, lalu pindai ulang.</p>
              {reviewReasons.length ? <p className="text-[0.6875rem] text-[#a87c7c]">Alasan sistem: {identify.reasons.join(", ")}</p> : null}
            </div>
          ) : null}

          <div className={`grid gap-2 rounded-[1.25rem] border p-4 ${ready ? "border-[#fbbf24] bg-[linear-gradient(160deg,#fffbeb,#fef3c7)]" : "border-[#fde68a] bg-[#fffdf5]"}`}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[0.625rem] font-bold tracking-[0.14em] text-[#b15f00] uppercase">Estimasi poin</p>
              <span className="rounded-full bg-white/70 px-2.5 py-0.5 text-[0.625rem] font-bold text-[#b15f00]">{ready ? "Estimasi" : "Menunggu"}</span>
            </div>
            <p className="flex items-baseline gap-2 font-heading text-[2rem] leading-none font-extrabold text-[#131b2e] tabular-nums">
              +{qr?.pending_points ?? 0} <span className="text-sm font-bold text-[#b15f00]">Poin</span>
            </p>
            <p className="text-[0.6875rem] leading-relaxed text-[#7a4a08]">Poin tertunda; final setelah verifikasi fisik mitra. Alokasi insentif Rp1.000 per 40 poin.</p>
          </div>

          {ready && qr ? (
            <div className="animate-fade-up grid gap-3 justify-items-center rounded-[1.25rem] border border-[#b7e4d0] bg-[#f6fdf9] p-4">
              <QrImage payload={qr.qr_payload} />
              <p className="font-heading text-sm font-bold text-[#131b2e]">Tunjukkan QR ke petugas mitra</p>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ecfdf5] px-3 py-1 text-xs font-bold text-[#006948]">
                <span className="size-1.5 animate-pulse-soft rounded-full bg-[#10b981]" aria-hidden="true" /> Berlaku {countdown ?? "—"}
              </span>
              <p className="text-center text-[0.6875rem] leading-relaxed text-[#5c6b64]">Kode manual tersedia bila kamera petugas gagal. QR lama otomatis dicabut saat diterbitkan ulang; simpan hanya untuk petugas.</p>
              <div className="flex w-full flex-wrap gap-2">
                <button type="button" onClick={reissue} disabled={busy !== null} className="inline-flex min-h-10 flex-1 items-center justify-center rounded-full border border-[#cfe0d7] bg-white px-4 py-2 text-xs font-bold text-[#006948] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#10b981] hover:bg-[#ecfdf5] disabled:opacity-55">{busy === "reissue" ? "Menerbitkan…" : "Terbitkan ulang QR"}</button>
                <button type="button" onClick={() => navigator.clipboard?.writeText(qr.token).catch(() => {})} className="inline-flex min-h-10 items-center justify-center rounded-full px-4 py-2 text-xs font-semibold text-[#3d4a42] transition-colors hover:bg-[#f2f3ff]">Salin kode</button>
              </div>
            </div>
          ) : null}

          {identify?.status === "AWAITING_CONFIRMATION" && candidate ? (
            <button type="button" onClick={() => setDialogOpen(true)} className="group inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(100deg,#006948,#10b981)] px-5 py-3 text-sm font-bold text-white shadow-[0_14px_28px_-14px_rgba(0,105,72,0.9)] transition-all duration-300 hover:-translate-y-0.5 hover:brightness-105">
              Konfirmasi & Klaim Poin <Icon name="arrow" size={16} className="transition-transform duration-300 group-hover:translate-x-1" />
            </button>
          ) : null}
          {identify ? <button type="button" onClick={reset} className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-[#3d4a42] transition-colors hover:bg-[#f2f3ff]">Pindai ulang kemasan lain</button> : null}
        </Panel>

        <Panel className="animate-fade-up delay-200 grid gap-3 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <IconTile icon="pin" tone="emerald" />
              <h2 className="font-heading text-sm font-bold text-[#131b2e]">Titik Setoran Terpilih</h2>
            </div>
            <span className={`flex-none rounded-full px-2.5 py-1 text-[0.625rem] font-bold ${point ? "bg-[#ecfdf5] text-[#006948]" : "bg-[#fffbeb] text-[#b15f00]"}`}>{point ? "Aktif" : "Belum dipilih"}</span>
          </div>
          <div className="rounded-[1.1rem] border border-[#e2ece6] bg-[#f8fbf9] p-3.5">
            <p className="font-heading text-sm font-bold break-words text-[#131b2e]">{point?.name ?? "Pilih titik setoran mitra"}</p>
            <p className="mt-1 text-xs leading-relaxed text-[#5c6b64]">{point?.address ?? "Titik pengumpulan mitra."}</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link href="/app/history" className="inline-flex items-center gap-1 text-xs font-bold text-[#006948] transition-colors hover:text-[#004f35]">Lihat riwayat klaim <Icon name="arrow" size={14} /></Link>
            <span className="rounded-full bg-[#f2f3ff] px-2.5 py-1 text-[0.625rem] font-semibold text-[#3d4a42]">Data titik pengumpulan</span>
          </div>
        </Panel>
      </div>

      <dialog ref={dialogRef} aria-label="Konfirmasi klaim poin" className="confirm-dialog !w-[min(31rem,calc(100vw-1rem))] !rounded-[1.75rem] !p-0 !shadow-[0_30px_70px_-20px_rgba(2,21,13,0.6)]"
        onClose={() => setDialogOpen(false)}
        onClick={(event) => { if (event.target === event.currentTarget) setDialogOpen(false); }}>
        <div className="grid gap-4 p-5 sm:gap-5 sm:p-7">
          <header className="flex items-start justify-between gap-4">
            <span className="grid size-12 place-items-center rounded-full bg-[linear-gradient(135deg,#fcd34d,#f59e0b)] text-[#3b2500] shadow-[0_10px_20px_-8px_rgba(245,158,11,0.7)]"><Icon name="coins" size={22} /></span>
            <button type="button" onClick={() => setDialogOpen(false)} className="grid size-9 place-items-center rounded-full text-[#5c6b64] transition-colors hover:bg-[#f2f3ff] hover:text-[#131b2e]" aria-label="Tutup dialog"><Icon name="close" size={18} /></button>
          </header>
          <div className="grid gap-1">
            <h2 className="font-heading text-xl font-extrabold tracking-[-0.02em] text-[#131b2e]">Konfirmasi &amp; Klaim Poin</h2>
            <p className="text-xs leading-relaxed text-[#5c6b64]">Pastikan data kemasan sesuai sebelum membuat QR setoran; tarif aktif dikunci saat konfirmasi.</p>
          </div>
          <div className="grid gap-2 rounded-[1.25rem] border border-[#e2ece6] bg-[#f8fbf9] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-heading text-sm font-bold break-words text-[#131b2e]">{candidate?.name ?? "—"}</p>
              {candidate ? <span className="rounded-full border border-[#b7e4d0] bg-white px-2.5 py-1 text-[0.6875rem] font-bold text-[#006948]">{MATERIAL_LABEL[candidate.material_category] ?? candidate.material_category}</span> : null}
            </div>
            <p className="text-[0.6875rem] leading-relaxed text-[#5c6b64]">Berat aktual ditimbang mitra saat penerimaan fisik.</p>
          </div>
          <div className="grid gap-2 rounded-[1.25rem] border border-[#fbbf24] bg-[linear-gradient(160deg,#fffbeb,#fef3c7)] p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[0.625rem] font-bold tracking-[0.14em] text-[#b15f00] uppercase">Estimasi poin</p>
              <span className="rounded-full bg-white/70 px-2.5 py-0.5 text-[0.625rem] font-bold text-[#b15f00]">Program</span>
            </div>
            <p className="font-heading text-lg font-extrabold text-[#131b2e]">Mengikuti tarif aktif</p>
            <p className="text-[0.6875rem] leading-relaxed text-[#7a4a08]">Tarif aktif: 40 poin per botol 42 g dengan alokasi Rp1.000 (400 konsumen · 300 mitra · 200 pengolah · 100 platform). Bukan saldo tunai; bisa berbeda jika tarif kampanye berubah.</p>
          </div>
          <dl className="grid gap-2.5 rounded-[1.25rem] border border-[#e2ece6] p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2"><dt className="text-xs text-[#5c6b64]">Status setelah konfirmasi</dt><dd><StatusChip status="READY_FOR_DROPOFF" /></dd></div>
            <div className="flex flex-wrap items-center justify-between gap-2"><dt className="text-xs text-[#5c6b64]">Poin</dt><dd className="text-xs font-semibold text-[#131b2e]">tertunda → final setelah verifikasi</dd></div>
            <div className="flex flex-wrap items-center justify-between gap-2"><dt className="text-xs text-[#5c6b64]">Masa klaim</dt><dd className="text-xs font-semibold text-[#131b2e]">24 jam · QR 30 menit</dd></div>
          </dl>
          {error && dialogOpen ? <p role="alert" className="rounded-xl bg-[#fff1f1] px-4 py-3 text-sm text-[#a82828]">{error}</p> : null}
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={() => setDialogOpen(false)} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-[#cfe0d7] bg-white px-4 py-2.5 text-sm font-bold text-[#006948] transition-colors hover:bg-[#ecfdf5]">Batal</button>
            <button type="button" onClick={confirm} disabled={busy !== null} className="inline-flex min-h-11 flex-[2] items-center justify-center gap-2 rounded-full bg-[linear-gradient(100deg,#006948,#10b981)] px-4 py-2.5 text-sm font-bold text-white shadow-[0_14px_28px_-14px_rgba(0,105,72,0.9)] transition-all duration-300 hover:brightness-105 disabled:opacity-55">
              {busy === "confirm" ? <><span className="ui-spinner" aria-hidden="true" /> Menyiapkan QR…</> : <>Konfirmasi &amp; Buat QR <Icon name="arrow" size={16} /></>}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
