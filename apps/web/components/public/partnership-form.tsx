"use client";
import { useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { FormField, Input, Select } from "@/components/ui/form-field";
import { ApiError, claimApi } from "@/lib/claims/client";

type Receipt = { id: string; status: "PENDING"; type: "BRAND" | "PARTNER"; is_demo: true };

const MAX_BYTES = 5 * 1024 * 1024;

export function PartnershipForm({ signedIn }: { signedIn: boolean }) {
  const [type, setType] = useState<"PARTNER" | "BRAND">("PARTNER");
  const [orgName, setOrgName] = useState("");
  const [city, setCity] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [evidence, setEvidence] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const isBrand = type === "BRAND";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (isBrand && !evidence) { setError("Unggah bukti kepemilikan brand (foto/berkas gambar) sebelum mengirim."); return; }
    if (evidence && evidence.size > MAX_BYTES) { setError("Ukuran bukti maksimal 5 MB."); return; }
    setBusy(true);
    try {
      const form = new FormData();
      form.append("type", type);
      form.append("org_name", orgName);
      if (city) form.append("city", city);
      form.append("contact_name", contactName);
      if (phone) form.append("contact_phone", phone);
      if (note) form.append("note", note);
      if (isBrand && evidence) form.append("evidence", evidence);
      const data = await claimApi<Receipt>("/api/v1/applications", { method: "POST", body: form });
      setReceipt(data);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti.");
    } finally { setBusy(false); }
  };

  if (!signedIn) {
    return <div className="ui-state">
      <p className="ui-state-title">Masuk dulu untuk mengajukan</p>
      <p className="ui-muted">Pengajuan mitra/brand butuh akun. Daftar akun dasar (gratis) lalu kembali ke halaman ini untuk mengirim pengajuan. Akun bisnis tetap disetujui admin.</p>
      <div className="ui-actions"><Link href="/register" className="ui-button ui-button-primary">Daftar akun</Link><Link href="/login?next=/kemitraan" className="ui-button ui-button-secondary">Masuk</Link></div>
    </div>;
  }

  if (receipt) {
    return <div className="grid gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-heading text-sm font-bold">Pengajuan terkirim</p>
        <Badge tone="warning">Menunggu tinjauan admin</Badge>
      </div>
      <p className="ui-field-hint">Jenis: {receipt.type === "BRAND" ? "Brand" : "Mitra (pengepul & pengelola)"} · status PENDING. Admin akan memverifikasi{receipt.type === "BRAND" ? " bukti kepemilikan brand" : " data mitra"} lalu mengaktifkan organisasi Anda. Anda bisa memantau status di halaman ini setelah login.</p>
      <Link href="/auth/continue" className="ui-button ui-button-secondary w-fit">Ke ruang saya</Link>
    </div>;
  }

  return <form onSubmit={submit} className="grid gap-4">
    {error ? <p role="alert" className="ui-notice ui-tone-danger">{error}</p> : null}

    <FormField id="app-type" label="Jenis pengajuan" hint="Mitra = satu organisasi yang sekaligus mengepul dan mengolah." required>
      <Select id="app-type" value={type} onChange={(event) => setType(event.target.value as "PARTNER" | "BRAND")}>
        <option value="PARTNER">Mitra (pengepul & pengelola)</option>
        <option value="BRAND">Brand / produsen</option>
      </Select>
    </FormField>

    <div className="grid gap-4 sm:grid-cols-2">
      <FormField id="app-org" label={isBrand ? "Nama brand" : "Nama organisasi mitra"} required>
        <Input id="app-org" value={orgName} maxLength={120} required onChange={(event) => setOrgName(event.target.value)} placeholder={isBrand ? "mis. Aurelia Skincare" : "mis. Bank Sampah Sejahtera"} />
      </FormField>
      <FormField id="app-city" label="Kota operasional">
        <Input id="app-city" value={city} maxLength={80} onChange={(event) => setCity(event.target.value)} placeholder="mis. Bandung" />
      </FormField>
      <FormField id="app-contact" label="Nama penanggung jawab" required>
        <Input id="app-contact" value={contactName} maxLength={80} required onChange={(event) => setContactName(event.target.value)} placeholder="Nama lengkap" autoComplete="name" />
      </FormField>
      <FormField id="app-phone" label="Nomor kontak (opsional)" hint="Telepon/WhatsApp untuk verifikasi admin.">
        <Input id="app-phone" value={phone} maxLength={40} onChange={(event) => setPhone(event.target.value)} placeholder="08xx" inputMode="tel" autoComplete="tel" />
      </FormField>
    </div>

    <FormField id="app-note" label="Catatan (opsional)" hint="Kapasitas, jenis material, atau info lain untuk admin.">
      <textarea id="app-note" className="ui-control" rows={3} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
    </FormField>

    {isBrand ? <div className="grid gap-2 rounded-[var(--radius-control)] border border-[#f59e0b55] bg-[var(--color-warning-bg)] p-4">
      <p className="font-heading text-sm font-bold">Bukti kepemilikan brand (wajib)</p>
      <p className="ui-field-hint">Unggah foto/berkas gambar yang menunjukkan Anda pemilik/penanggung jawab brand (mis. kemasan berlogo, dokumen merek). Hanya gambar ≤5 MB; disimpan privat untuk verifikasi admin.</p>
      <input type="file" accept="image/jpeg,image/png,image/webp" className="ui-control" aria-label="Bukti kepemilikan brand"
        onChange={(event) => { setEvidence(event.target.files?.[0] ?? null); }} />
      {evidence ? <p className="ui-field-hint">Dipilih: {evidence.name}</p> : null}
    </div> : null}

    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="ui-field-hint flex items-start gap-2"><Icon name="shield" size={15} className="mt-0.5 flex-none text-[var(--color-brand)]" /> Pengajuan tidak otomatis memberi akses; admin memverifikasi sebelum aktivasi.</p>
      <button type="submit" className="ui-button ui-button-primary" disabled={busy}>
        {busy ? <><span className="ui-spinner" aria-hidden="true" /> Mengirim…</> : <><Icon name="arrow" size={16} /> Kirim pengajuan</>}
      </button>
    </div>
  </form>;
}