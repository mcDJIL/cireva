"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { StatusChip } from "@/components/ui/status-chip";
import { ApiError, claimApi } from "@/lib/claims/client";

type Point = { id: string; name: string; address: string };
type Candidate = { product_id: string; name: string; material_category: string; confidence: string | null };
type IdentifyData = { claim_id: string; status: "AWAITING_CONFIRMATION" | "REVIEW_REQUIRED"; candidates: Candidate[]; source: string; reasons: string[] };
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
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (!target) return null;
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
    ? <img src={src} width={200} height={200} alt="QR setoran berisi kode klaim" className="rounded-[var(--radius-control)]" />
    : <span className="ui-badge ui-tone-warning">QR tidak dapat dirender — gunakan kode manual.</span>;
}

export function ScanWorkbench({ points }: { points: Point[] }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [camera, setCamera] = useState<"idle" | "starting" | "ready" | "denied" | "unavailable">("idle");
  const [preview, setPreview] = useState<{ url: string; source: "CAMERA" | "MANUAL_REVIEW" } | null>(null);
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
        setPreview({ url: URL.createObjectURL(blob), source: "CAMERA" });
        stopCamera();
        setCamera("idle");
      }
    }, "image/jpeg", 0.9);
  };

  const pickFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) setPreview({ url: URL.createObjectURL(file), source: "MANUAL_REVIEW" });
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
      const file = await (await fetch(preview.url)).blob();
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

  return <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr] xl:items-start">
    <div className="ui-stack">
      <section className="ui-card grid gap-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid gap-1">
            <h2 className="flex items-center gap-2 text-lg"><span className="grid size-10 place-items-center rounded-[var(--radius-control)] bg-[var(--color-brand)] text-white"><Icon name="scan" size={20} /></span> Kamera Pemindai</h2>
            <p className="ui-field-hint">AI menyarankan kandidat produk; verifikasi fisik mitra menentukan poin final.</p>
          </div>
          <Badge tone={ready ? "success" : busy ? "warning" : "neutral"}>{ready ? "Siap setoran" : busy ? "Memproses…" : "Siap pindai"}</Badge>
        </header>
        <div className="scan-viewport" data-state={camera}>
          <span className="corner tl" aria-hidden="true" /><span className="corner tr" aria-hidden="true" /><span className="corner bl" aria-hidden="true" /><span className="corner br" aria-hidden="true" />
          {preview
            ? <img src={preview.url} alt="Pratinjau foto kemasan" className="scan-media" />
            : <video ref={videoRef} playsInline muted className={camera === "ready" ? "scan-media" : "hidden"} />}
          {camera !== "ready" && !preview ? <div className="grid place-items-center gap-3 p-8 text-center">
            <span className="grid size-16 place-items-center rounded-full border border-dashed border-[#85f8c466] text-[#85f8c4]"><Icon name="scan" size={26} /></span>
            <p className="max-w-xs text-sm text-[var(--color-on-dark)]">{camera === "denied"
              ? "Izin kamera ditolak. Aktifkan izin di pengaturan peramban, atau unggah foto."
              : camera === "unavailable" ? "Kamera tidak tersedia di perangkat ini. Unggah foto sebagai alternatif."
                : "Arahkan kemasan kosmetik ke kamera atau unggah foto wadah."}</p>
            {camera === "denied" || camera === "unavailable" ? <button type="button" onClick={startCamera} className="ui-button ui-button-secondary">Coba kamera lagi</button> : null}
          </div> : null}
          {camera === "starting" ? <p className="grid place-items-center p-8 text-sm text-[var(--color-muted-on-dark)]">Memulai kamera…</p> : null}
          {busy ? <p role="status" className="ui-badge ui-tone-warning absolute inset-x-0 bottom-3 mx-auto w-fit">{busy === "upload" ? "Mengunggah foto…" : busy === "identify" ? "Mengenali kemasan…" : "Menyiapkan QR…"}</p> : null}
        </div>
        <div className="ui-actions">
          {camera === "ready"
            ? <button type="button" onClick={captureFrame} className="ui-button ui-button-primary"><Icon name="scan" size={16} /> Ambil Foto</button>
            : <button type="button" onClick={startCamera} disabled={!!preview || busy !== null} className="ui-button ui-button-primary"><Icon name="scan" size={16} /> Aktifkan Kamera</button>}
          <label className={`ui-button ui-button-secondary ${busy ? "pointer-events-none opacity-60" : ""}`}>
            <Icon name="box" size={16} /> Unggah Foto
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pickFile} disabled={busy !== null} />
          </label>
          {preview ? <button type="button" onClick={reset} className="ui-button ui-button-ghost">Pindai ulang</button> : null}
        </div>
        <div className="ui-field">
          <label htmlFor="point" className="ui-field-label">Titik setoran mitra</label>
          <select id="point" className="ui-control" value={pointId} onChange={(event) => setPointId(event.target.value)}>
            {points.length === 0 ? <option value="">Tidak ada titik aktif</option> : null}
            {points.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.address}</option>)}
          </select>
          <p className="ui-field-hint">{point ? `${point.name} — ${point.address}` : "Titik pengumpulan mitra (data demo)."}</p>
        </div>
        {error && !dialogOpen ? <p role="alert" className="ui-notice ui-tone-danger">{error}</p> : null}
        {preview && !identify && !qr ? <button type="button" onClick={submit} disabled={busy !== null || !pointId} className="ui-button ui-button-primary w-full">
          {busy ? "Memproses…" : "Kirim & Kenali Kemasan"}
        </button> : null}
      </section>

      <section className="ui-card grid gap-4">
        <h2 className="flex items-center gap-2 text-base"><Icon name="recycle" size={18} className="text-[var(--color-brand)]" /> Material yang didukung</h2>
        <p className="ui-field-hint">Kategori contoh mengikuti katalog demo; kecocokan akhir diverifikasi mitra lewat ceklis fisik.</p>
        <div className="flex flex-wrap gap-2">{MATERIALS.map((material) => <span key={material} className="ui-chip">{material}</span>)}</div>
      </section>

      <section className="ui-card grid gap-4">
        <h2 className="flex items-center gap-2 text-base"><Icon name="spark" size={18} className="text-[var(--color-brand)]" /> 3 Langkah Praktis Pemindaian</h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {[
            { no: "01", title: "Bersihkan wadah", body: "Bilas sisa cairan skincare & keringkan botol dari residu." },
            { no: "02", title: "Pindai kemasan", body: "AI menyarankan kandidat produk dari katalog demo." },
            { no: "03", title: "Setor ke mitra", body: "Tunjukkan QR ke petugas; poin final setelah timbangan." },
          ].map((step) => <li key={step.no} className="rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] p-4">
            <p className="flex items-center gap-2 font-heading text-sm font-bold"><span className={`grid size-6 place-items-center rounded-full text-xs font-bold text-white ${step.no === "03" ? "bg-[var(--color-accent-end)]" : "bg-[var(--color-brand)]"}`}>{step.no}</span> {step.title}</p>
            <p className="ui-field-hint mt-1">{step.body}</p>
          </li>)}
        </ol>
      </section>
    </div>

    <div className="ui-stack">
      <section className="ui-card grid gap-4" aria-live="polite">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg"><span className="grid size-10 place-items-center rounded-[var(--radius-control)] bg-[var(--color-success-bg)] text-[var(--color-brand)]"><Icon name="eye" size={20} /></span> Hasil Deteksi</h2>
          {qr ? <Badge tone="success">Siap setor</Badge> : identify?.status === "AWAITING_CONFIRMATION" ? <Badge tone="warning">Kandidat siap</Badge> : identify?.status === "REVIEW_REQUIRED" ? <Badge tone="warning">Perlu tinjauan</Badge> : <Badge tone="neutral">Menunggu scan</Badge>}
        </header>

        {!identify && !qr ? <div className="grid gap-4 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-5">
          <p className="font-heading font-bold">Belum ada kemasan terdeteksi</p>
          <p className="ui-muted text-sm">Aktifkan kamera atau unggah foto wadah untuk memulai analisis. Foto manual selalu ditinjau petugas.</p>
        </div> : null}

        {candidate ? <div className="grid gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-heading font-bold">{candidate.name}</p>
            <span className="ui-chip">{MATERIAL_LABEL[candidate.material_category] ?? candidate.material_category}</span>
          </div>
          <p className="ui-field-hint">Kandidat saran AI{identify?.source === "MANUAL_REVIEW" ? " dari tinjauan petugas" : ""}; bukan bukti bahan atau berat.</p>
        </div> : null}

        {identify?.status === "REVIEW_REQUIRED" ? <div className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-warning-bg)] p-4">
          <p className="font-heading text-sm font-bold text-[var(--color-warning)]">Perlu tinjauan manual</p>
          {reviewReasons.map((reason, index) => <p key={index} className="ui-field-hint">{reason}</p>)}
          <p className="ui-field-hint">Pantau status di Riwayat; petugas akan menyetujui atau menolak kandidat.</p>
        </div> : null}

        <div className={`grid gap-4 rounded-[var(--radius-card)] border p-5 ${ready ? "border-[var(--color-accent)]" : "border-[var(--color-border)]"} bg-[#fffbeb]`}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[.6875rem] font-bold tracking-[.12em] text-[var(--color-warning)] uppercase">Estimasi poin (demo)</p>
            <span className="ui-badge ui-tone-neutral">{ready ? "Estimasi" : "Menunggu"}</span>
          </div>
          <p className="text-3xl font-bold tabular-nums">+{qr?.pending_points ?? 0} <span className="text-base">Poin</span></p>
          <p className="ui-field-hint">Poin tertunda; final setelah verifikasi fisik mitra. Alokasi demo Rp1.000 per 40 poin — bukan pembayaran.</p>
        </div>

        {ready && qr ? <div className="grid gap-3 justify-items-center rounded-[var(--radius-card)] border border-[var(--color-border)] p-5">
          <QrImage payload={qr.qr_payload} />
          <p className="font-heading text-sm font-bold">Tunjukkan QR ke petugas mitra</p>
          <p className="ui-field-hint text-center">Berlaku {countdown ?? "—"} · kode manual tersedia bila kamera petugas gagal.</p>
          <div className="ui-actions w-full">
            <button type="button" onClick={reissue} disabled={busy !== null} className="ui-button ui-button-secondary flex-1">{busy === "reissue" ? "Menerbitkan…" : "Terbitkan ulang QR"}</button>
            <button type="button" onClick={() => navigator.clipboard?.writeText(qr.token).catch(() => {})} className="ui-button ui-button-ghost">Salin kode</button>
          </div>
          <p className="ui-field-hint text-center">QR lama otomatis dicabut saat diterbitkan ulang; simpan hanya untuk petugas.</p>
        </div> : null}

        {identify?.status === "AWAITING_CONFIRMATION" && candidate ? <button type="button" onClick={() => setDialogOpen(true)} className="ui-button ui-button-primary w-full">
          Konfirmasi & Buat QR <Icon name="arrow" size={16} />
        </button> : null}
        {identify ? <button type="button" onClick={reset} className="ui-button ui-button-ghost w-full">Pindai ulang kemasan lain</button> : null}
      </section>

      <section className="ui-card grid gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base"><Icon name="pin" size={18} className="text-[var(--color-brand)]" /> Titik setoran terpilih</h2>
          <Badge tone={point ? "success" : "warning"}>{point ? "Aktif" : "Belum dipilih"}</Badge>
        </div>
        <p className="text-sm font-semibold">{point?.name ?? "Pilih titik setoran mitra"}</p>
        <p className="ui-field-hint">{point?.address ?? "Titik pengumpulan mitra dari data demo."}</p>
        <Link className="ui-link text-sm" href="/app/history">Lihat riwayat klaim →</Link>
      </section>
    </div>

    <dialog ref={dialogRef} aria-label="Konfirmasi klaim poin" className="confirm-dialog"
      onClose={() => setDialogOpen(false)}
      onClick={(event) => { if (event.target === event.currentTarget) setDialogOpen(false); }}>
      <div className="grid gap-5 p-6 sm:p-8">
        <header className="flex items-start justify-between gap-4">
          <span className="grid size-12 place-items-center rounded-full bg-[#fffbeb] text-[var(--color-accent-end)]"><Icon name="coins" size={22} /></span>
          <button type="button" onClick={() => setDialogOpen(false)} className="ui-button ui-button-ghost ui-icon-button" aria-label="Tutup dialog"><Icon name="chevron" size={18} className="rotate-90" /></button>
        </header>
        <h2 className="text-xl">Konfirmasi & Klaim Poin</h2>
        <p className="ui-muted text-sm">Pastikan data kemasan sesuai sebelum membuat QR setoran; tarif demo dikunci saat konfirmasi.</p>
        <div className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-heading font-bold">{candidate?.name ?? "—"}</p>
            {candidate ? <span className="ui-chip">{MATERIAL_LABEL[candidate.material_category] ?? candidate.material_category}</span> : null}
          </div>
          <p className="ui-field-hint">Berat aktual ditimbang mitra saat penerimaan fisik.</p>
        </div>
        <div className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-accent)] bg-[#fffbeb] p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[.6875rem] font-bold tracking-[.12em] text-[var(--color-warning)] uppercase">Estimasi poin (demo)</p>
            <span className="ui-badge ui-tone-demo">Simulasi</span>
          </div>
          <p className="text-3xl font-bold tabular-nums">Mengikuti tarif aktif</p>
          <p className="ui-field-hint">Contoh demo: 40 poin per botol 42 g dengan alokasi Rp1.000 (400 konsumen · 300 mitra · 200 pengolah · 100 platform). Bukan saldo tunai; bisa berbeda jika tarif kampanye berubah.</p>
        </div>
        <div className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4 text-sm">
          <div className="flex justify-between gap-4"><span className="ui-muted">Status setelah konfirmasi</span><StatusChip status="READY_FOR_DROPOFF" /></div>
          <div className="flex justify-between gap-4"><span className="ui-muted">Poin</span><span className="font-semibold">tertunda → final setelah verifikasi</span></div>
          <div className="flex justify-between gap-4"><span className="ui-muted">Masa klaim</span><span className="font-semibold">24 jam · QR 30 menit</span></div>
        </div>
        {error && dialogOpen ? <p role="alert" className="ui-notice ui-tone-danger">{error}</p> : null}
        <div className="ui-actions">
          <button type="button" onClick={() => setDialogOpen(false)} className="ui-button ui-button-secondary flex-1">Batal</button>
          <button type="button" onClick={confirm} disabled={busy !== null} className="ui-button ui-button-primary flex-[2]">{busy === "confirm" ? "Menyiapkan QR…" : "Konfirmasi & Buat QR →"}</button>
        </div>
      </div>
    </dialog>
  </div>;
}
