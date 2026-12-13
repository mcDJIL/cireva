"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { ApiError, claimApi } from "@/lib/claims/client";
import type { ApplicationRow } from "@/lib/applications/service";

const wib = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));

export function ApplicationReview({ applications }: { applications: ApplicationRow[] }) {
  const router = useRouter();
  const [active, setActive] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<null | "APPROVE" | "REJECT">(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<{ id: string; url: string } | null>(null);
  const [evidenceBusy, setEvidenceBusy] = useState(false);

  const openEvidence = async (id: string) => {
    setEvidenceBusy(true); setError(null);
    try {
      const data = await claimApi<{ url: string; expires_in: number }>(`/api/v1/admin/applications/${id}/evidence`);
      setEvidence({ id, url: data.url });
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Bukti tidak dapat dimuat.");
    } finally { setEvidenceBusy(false); }
  };

  const decide = async (id: string, decision: "APPROVE" | "REJECT") => {
    if (reason.trim().length < 1) { setError("Tuliskan alasan/catatan tinjauan (1–240 karakter)."); return; }
    setBusy(decision); setError(null); setNotice(null);
    try {
      await claimApi(`/api/v1/admin/applications/${id}/review`, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ decision, reason: reason.trim() }),
      });
      setNotice(decision === "APPROVE" ? "Pengajuan disetujui; organisasi & akun diprovisi." : "Pengajuan ditolak.");
      setActive(null); setReason(""); setEvidence(null);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti.");
    } finally { setBusy(null); }
  };

  if (applications.length === 0) {
    return <div className="ui-state"><p className="ui-state-title">Belum ada pengajuan</p><p className="ui-muted">Pengajuan mitra/brand dari halaman /kemitraan akan muncul di sini untuk ditinjau.</p></div>;
  }

  return <div className="grid gap-3">
    {error ? <p role="alert" className="ui-notice ui-tone-danger">{error}</p> : null}
    {notice ? <p className="ui-notice ui-tone-success">{notice}</p> : null}
    {applications.map((app) => {
      const isActive = active === app.application_id;
      return <article key={app.application_id} className="grid gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-success-bg)] text-[var(--color-brand)]" aria-hidden="true"><Icon name={app.type === "BRAND" ? "leaf" : "recycle"} size={16} /></span>
            <div className="grid gap-0.5">
              <p className="font-heading text-sm font-bold">{app.org_name}</p>
              <p className="ui-field-hint">{app.type === "BRAND" ? "Brand" : "Mitra (pengepul & pengelola)"} · {app.city ?? "tanpa kota"} · diajukan {wib(app.created_at)} WIB</p>
            </div>
          </div>
          <Badge tone={app.status === "PENDING" ? "warning" : app.status === "APPROVED" ? "success" : "danger"}>{app.status}</Badge>
        </div>

        <div className="grid gap-1 text-sm">
          <p><span className="ui-field-hint">Penanggung jawab:</span> <strong>{app.contact_name}</strong>{app.contact_phone ? ` · ${app.contact_phone}` : ""}</p>
          <p className="ui-field-hint">Pemohon: {app.applicant_name}{app.applicant_city ? ` · ${app.applicant_city}` : ""}</p>
          {app.note ? <p className="ui-field-hint">Catatan: {app.note}</p> : null}
          {app.review_reason ? <p className="ui-field-hint">Tinjauan: {app.review_reason}{app.reviewed_at ? ` · ${wib(app.reviewed_at)} WIB` : ""}</p> : null}
        </div>

        {app.status === "PENDING" ? <>
          <div className="flex flex-wrap items-center gap-2">
            {app.has_evidence ? <button type="button" onClick={() => openEvidence(app.application_id)} disabled={evidenceBusy} className="ui-button ui-button-secondary min-h-8 !px-3 !py-1 text-xs"><Icon name="eye" size={14} /> {evidenceBusy ? "Memuat…" : "Lihat bukti brand"}</button>
              : <Badge tone="neutral">Tanpa bukti (mitra)</Badge>}
            {!isActive ? <button type="button" onClick={() => { setActive(app.application_id); setReason(""); setError(null); }} className="ui-button ui-button-primary min-h-8 !px-3 !py-1 text-xs">Tinjau</button> : null}
          </div>

          {evidence && evidence.id === app.application_id ? <div className="grid gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3">
            {/* Signed, short-lived private evidence URL. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={evidence.url} alt="Bukti kepemilikan brand" width={280} height={280} className="max-h-64 w-auto rounded-[var(--radius-control)] object-contain" />
            <p className="ui-field-hint">Tautan bukti berlaku 60 detik · bukti privat.</p>
          </div> : null}

          {isActive ? <div className="grid gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] p-3">
            <label htmlFor={`reason-${app.application_id}`} className="ui-field-label">Catatan tinjauan (wajib)</label>
            <textarea id={`reason-${app.application_id}`} className="ui-control" rows={2} maxLength={240} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="mis. bukti kepemilikan sesuai / data tidak lengkap" />
            <div className="ui-actions">
              <button type="button" onClick={() => decide(app.application_id, "APPROVE")} disabled={busy !== null} className="ui-button ui-button-primary min-h-9">{busy === "APPROVE" ? "Menyetujui…" : "Setujui & aktifkan"}</button>
              <button type="button" onClick={() => decide(app.application_id, "REJECT")} disabled={busy !== null} className="ui-button ui-button-danger min-h-9">{busy === "REJECT" ? "Menolak…" : "Tolak"}</button>
              <button type="button" onClick={() => { setActive(null); setReason(""); }} disabled={busy !== null} className="ui-button ui-button-ghost min-h-9">Batal</button>
            </div>
            <p className="ui-field-hint">Setujui hanya jika {app.type === "BRAND" ? "bukti kepemilikan brand valid" : "data mitra valid"}. Persetujuan membuat organisasi + membership dan (untuk mitra) titik setor default.</p>
          </div> : null}
        </> : null}
      </article>;
    })}
  </div>;
}