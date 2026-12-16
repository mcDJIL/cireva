"use client";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { FormField, Input, Select } from "@/components/ui/form-field";
import { ApiError, claimApi } from "@/lib/claims/client";
import { MATERIALS, MATERIAL_LABEL } from "./labels";

type Lookup = {
  claim_id: string; status: "READY_FOR_DROPOFF"; point_id: string; collection_point: string;
  pending_points: number; is_demo: true; token_expires_at: string; claim_expires_at: string;
  product: { id: string; sku: string; name: string; material_category: string };
};
type AcceptReceipt = {
  claim_id: string; status: "COLLECTED"; verification_id: string; measured_weight_g: number;
  points_awarded: number; consumer_cost_rp: number; partner_fee_rp: number; processor_reserved_rp: number;
  platform_fee_rp: number; program_commitment_rp: number; is_demo: true;
};
type RejectReceipt = { claim_id: string; status: "REJECTED"; verification_id: string; is_demo: true };

const ID_RE = /^[A-Za-z0-9_-]{43}$/;
const rupiah = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);

function useCountdown(target: string | null) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (!target || now === null) return null;
  const total = Math.max(0, Math.floor((Date.parse(target) - now) / 1000));
  return { total, label: `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}` };
}

export function VerifyWorkbench() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [token, setToken] = useState("");
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [busy, setBusy] = useState<null | "lookup" | "accept" | "reject">(null);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<AcceptReceipt | RejectReceipt | null>(null);
  const [weight, setWeight] = useState("");
  const [material, setMaterial] = useState("GLASS");
  const [checked, setChecked] = useState(false);
  const [reason, setReason] = useState("");
  const [camera, setCamera] = useState<"idle" | "starting" | "scanning" | "denied" | "unsupported" | "unavailable">("idle");
  const countdown = useCountdown(lookup?.token_expires_at ?? null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);
  useEffect(() => stopCamera, [stopCamera]);

  const lookupToken = async (value: string) => {
    if (!ID_RE.test(value.trim())) { setError("Kode QR setoran harus 43 karakter (base64url). Minta konsumen menampilkan QR terbaru."); return; }
    setBusy("lookup"); setError(null); setReceipt(null);
    try {
      const data = await claimApi<Lookup>("/api/v1/partner/lookup", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: value.trim() }),
      });
      setLookup(data);
      setMaterial(data.product.material_category);
      setWeight("");
      setChecked(false);
      setReason("");
    } catch (failure) {
      setLookup(null);
      setError(failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti.");
    } finally {
      setBusy(null);
    }
  };

  const startCamera = async () => {
    setError(null);
    // Preview opens independently of QR detection; browsers without
    // BarcodeDetector still show the live camera plus manual entry fallback.
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamera("unsupported");
      setError("Kamera tidak tersedia di browser/konteks ini. Gunakan HTTPS atau localhost, lalu tempel kode QR manual.");
      return;
    }
    setCamera("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try { await videoRef.current.play(); } catch { /* autoplay policy; user gesture already given */ }
      }
      setCamera("scanning");
      const Detector = (window as unknown as { BarcodeDetector?: new (options?: { formats?: string[] }) => { detect: (source: CanvasImageSource) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
      if (!Detector) return; // live preview only; manual paste remains available
      const detector = new Detector({ formats: ["qr_code"] });
      const scan = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const found = await detector.detect(videoRef.current);
          const value = found.find((code) => ID_RE.test(code.rawValue.trim()))?.rawValue.trim();
          if (value) { stopCamera(); setCamera("idle"); setToken(value); await lookupToken(value); return; }
        } catch { /* keep scanning */ }
        setTimeout(scan, 350);
      };
      void scan();
    } catch (failure) {
      setCamera(failure instanceof DOMException && failure.name === "NotAllowedError" ? "denied" : "unavailable");
      stopCamera();
    }
  };

  const accept = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!lookup) return;
    const grams = Number(weight);
    if (!Number.isInteger(grams) || grams <= 0) { setError("Masukkan berat aktual dalam gram (bilangan bulat positif)."); return; }
    if (!checked) { setError("Konfirmasi pemeriksaan fisik sebelum menerima setoran."); return; }
    setBusy("accept"); setError(null);
    try {
      const data = await claimApi<AcceptReceipt>(`/api/v1/partner/claims/${lookup.claim_id}/accept`, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ token: token.trim(), measured_weight_g: grams, material_confirmed: material, physical_checked: true }),
      });
      setReceipt(data); setLookup(null); setToken("");
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti.");
    } finally { setBusy(null); }
  };

  const reject = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!lookup) return;
    if (reason.trim().length < 1) { setError("Tuliskan alasan penolakan (1–240 karakter)."); return; }
    setBusy("reject"); setError(null);
    try {
      const data = await claimApi<RejectReceipt>(`/api/v1/partner/claims/${lookup.claim_id}/reject`, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ token: token.trim(), reason: reason.trim() }),
      });
      setReceipt(data); setLookup(null); setToken("");
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti.");
    } finally { setBusy(null); }
  };

  return <div className="brand-columns">
    <section className="ui-card grid content-start gap-4" aria-label="Pindai atau tempel kode QR setoran">
      <div className="grid gap-1">
        <h2 className="text-lg">Verifikasi QR Setoran</h2>
        <p className="ui-field-hint">Minta konsumen menunjukkan QR setoran. Validitas titik, klaim, dan QR dicek ulang server sebelum penerimaan.</p>
      </div>

      <div className="scan-viewport">
        <video ref={videoRef} className="scan-media" muted autoPlay playsInline aria-label="Pratinjau kamera pemindai QR" />
        <span className="corner tl" aria-hidden="true" /><span className="corner tr" aria-hidden="true" /><span className="corner bl" aria-hidden="true" /><span className="corner br" aria-hidden="true" />
        {camera !== "scanning" ? (
          <div className="relative z-[1] grid justify-items-center gap-2 p-6 text-center">
            <Icon name="qr" size={40} />
            <p className="font-heading text-sm font-bold">Scan QR atau masukkan kode manual</p>
            <p className="text-xs text-[var(--color-muted-on-dark)]">Kamera hanya membaca kode; keputusan tetap oleh petugas.</p>
          </div>
        ) : (
          <div className="absolute inset-x-0 bottom-0 z-[1] grid justify-items-center pb-3 text-center">
            <p className="rounded-full bg-[#02150dcc] px-3 py-1.5 text-xs font-semibold text-[#85f8c4] backdrop-blur">Arahkan kamera ke QR konsumen — deteksi berhenti saat kode terbaca</p>
          </div>
        )}
        {camera === "scanning" ? <span className="animate-scan-line absolute inset-x-6 h-px bg-[linear-gradient(90deg,transparent,#85f8c4,transparent)]" aria-hidden="true" /> : null}
      </div>
      <div className="ui-actions">
        <button type="button" onClick={camera === "scanning" ? () => { stopCamera(); setCamera("idle"); } : startCamera} className="ui-button ui-button-secondary" disabled={camera === "starting"}>
          <Icon name="scan" size={16} /> {camera === "scanning" ? "Hentikan kamera" : camera === "starting" ? "Menyiapkan…" : "Pindai kamera"}
        </button>
        {camera === "denied" ? <span className="ui-badge ui-tone-warning">Izin kamera ditolak — cek izin browser lalu coba lagi</span> : null}
        {camera === "unavailable" ? <span className="ui-badge ui-tone-warning">Kamera tidak tersedia</span> : null}
        {camera === "unsupported" ? <span className="ui-badge ui-tone-warning">Kamera tidak didukung — tempel kode manual</span> : null}
      </div>

      <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); void lookupToken(token); }}>
        <FormField id="verify-token" label="Kode QR setoran" hint="43 karakter base64url dari QR konsumen. Token mentah tidak disimpan." required>
          <Input id="verify-token" value={token} onChange={(event: ChangeEvent<HTMLInputElement>) => setToken(event.target.value)} autoComplete="off" spellCheck={false} placeholder="Tempel kode QR di sini" />
        </FormField>
        <button type="submit" className="ui-button ui-button-primary w-fit" disabled={busy === "lookup"}>
          {busy === "lookup" ? <><span className="ui-spinner" aria-hidden="true" /> Membuka…</> : <><Icon name="eye" size={16} /> Buka klaim</>}
        </button>
      </form>
    </section>

    <section className="ui-card grid content-start gap-4" aria-label="Pemeriksaan fisik dan keputusan">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg">Pemeriksaan Fisik</h2>
        <Badge tone="demo">Tanpa poin sebelum diterima</Badge>
      </div>

      {error ? <p role="alert" className="ui-notice ui-tone-danger">{error}</p> : null}

      {receipt ? <div className="grid gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-heading text-sm font-bold">{receipt.status === "COLLECTED" ? "Setoran diterima" : "Setoran ditolak"}</p>
          <Badge tone={receipt.status === "COLLECTED" ? "success" : "danger"}>{receipt.status === "COLLECTED" ? "COLLECTED" : "REJECTED"}</Badge>
        </div>
        {"measured_weight_g" in receipt ? <ul className="grid gap-1 text-sm">
          <li>Berat aktual: <strong className="tabular-nums">{receipt.measured_weight_g} g</strong></li>
          <li>Poin konsumen: <strong className="tabular-nums">{receipt.points_awarded} poin</strong> (final setelah penerimaan)</li>
          <li>Komisi mitra: <strong className="tabular-nums">{rupiah(receipt.partner_fee_rp)}</strong> · biaya program <strong className="tabular-nums">{rupiah(receipt.program_commitment_rp)}</strong></li>
        </ul> : <p className="ui-field-hint">Tidak ada poin, anggaran, atau komisi yang dicatat untuk penolakan.</p>}
        <p className="ui-field-hint">Tanda terima · nilai insentif program. Setoran kini masuk antrean batch.</p>
        <button type="button" className="ui-button ui-button-secondary w-fit" onClick={() => setReceipt(null)}>Verifikasi setoran lain</button>
      </div> : lookup ? <div className="grid gap-4">
        <div className="grid gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-heading text-sm font-bold">{lookup.product.name}</p>
            <Badge tone={countdown && countdown.total > 0 ? "success" : "danger"}>{countdown && countdown.total > 0 ? `QR ${countdown.label}` : "QR kedaluwarsa"}</Badge>
          </div>
          <p className="ui-field-hint">{lookup.product.sku} · material katalog {MATERIAL_LABEL[lookup.product.material_category] ?? lookup.product.material_category} · {lookup.collection_point}</p>
          <p className="ui-field-hint">Poin tertunda: {lookup.pending_points} · final setelah pemeriksaan fisik Anda.</p>
        </div>

        <form className="grid gap-4" onSubmit={accept}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="verify-weight" label="Berat aktual (gram)" hint="Ditimbang di titik serah; bukan estimasi." required>
              <Input id="verify-weight" inputMode="numeric" pattern="[0-9]*" value={weight} onChange={(event) => setWeight(event.target.value.replace(/[^0-9]/g, ""))} placeholder="mis. 42" />
            </FormField>
            <FormField id="verify-material" label="Material terkonfirmasi" hint="Harus sesuai material katalog produk." required>
              <Select id="verify-material" value={material} onChange={(event) => setMaterial(event.target.value)}>
                {MATERIALS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </Select>
            </FormField>
          </div>
          <label className="flex items-start gap-3 rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 text-sm">
            <input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)} className="mt-1 size-4" required />
            <span>Kemasan sudah diperiksa fisik: kosong, bersih, dan sesuai material. Poin hanya final setelah konfirmasi ini.</span>
          </label>
          <div className="ui-actions">
            <button type="submit" className="ui-button ui-button-primary" disabled={busy === "accept"}>{busy === "accept" ? <><span className="ui-spinner" aria-hidden="true" /> Menerima…</> : <><Icon name="check" size={16} /> Terima setoran</>}</button>
          </div>
        </form>

        <form className="grid gap-3 border-t border-[var(--color-border)] pt-4" onSubmit={reject}>
          <FormField id="verify-reason" label="Atau tolak setoran" hint="Alasan wajib, 1–240 karakter. Penolakan tidak memberi poin.">
            <Input id="verify-reason" value={reason} maxLength={240} onChange={(event) => setReason(event.target.value)} placeholder="mis. kemasan masih berisi produk" />
          </FormField>
          <button type="submit" className="ui-button ui-button-danger w-fit" disabled={busy === "reject"}>{busy === "reject" ? "Menolak…" : "Tolak setoran"}</button>
        </form>
      </div> : <div className="ui-state">
        <p className="ui-state-title">Belum ada klaim dibuka</p>
        <p className="ui-muted">Pindai QR atau tempel kode setoran untuk membuka detail kemasan sebelum menimbang dan menerima.</p>
      </div>}
    </section>
  </div>;
}