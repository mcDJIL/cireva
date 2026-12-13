import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { applicationListQuery, listApplications } from "@/lib/applications/service";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { ApplicationReview } from "@/components/admin/application-review";

export const metadata: Metadata = { title: "Pengajuan Kemitraan" };

export default async function ApplicationsPage() {
  const viewer = await requireRole(["ADMIN"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const [pending, approved, rejected] = await Promise.all([
    listApplications(db, applicationListQuery.parse({ limit: 50, status: "PENDING" })).catch(() => null),
    listApplications(db, applicationListQuery.parse({ limit: 20, status: "APPROVED" })).catch(() => null),
    listApplications(db, applicationListQuery.parse({ limit: 20, status: "REJECTED" })).catch(() => null),
  ]);
  const pendingItems = pending?.items ?? [];

  return <div className="brand-home">
    <header className="grid gap-2">
      <div className="flex flex-wrap gap-2"><Badge tone="demo">Kemitraan · data demo</Badge><Badge tone={pendingItems.length > 0 ? "warning" : "neutral"}>{pendingItems.length} menunggu</Badge></div>
      <h1>Pengajuan <span className="green-text">Kemitraan</span></h1>
      <p className="ui-muted max-w-2xl">Tinjau pengajuan mitra (pengepul & pengelola) dan brand. Untuk brand, verifikasi bukti kepemilikan sebelum menyetujui. Persetujuan memprovisi organisasi + akun; tidak ada akses otomatis tanpa tinjauan.</p>
    </header>

    <section className="brand-stats-3" aria-label="Ringkasan pengajuan">
      <div className="ui-card metric-card grid gap-3"><div className="flex items-start justify-between gap-2"><p className="font-heading text-sm font-bold">Menunggu Tinjauan</p><Badge tone="warning">PENDING</Badge></div><p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{pending?.items.length ?? "—"}</p><p className="ui-field-hint">Perlu keputusan admin</p><span className="metric-strip metric-strip-gold" aria-hidden="true" /></div>
      <div className="ui-card metric-card grid gap-3"><div className="flex items-start justify-between gap-2"><p className="font-heading text-sm font-bold">Disetujui</p><Badge tone="success">APPROVED</Badge></div><p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{approved?.items.length ?? "—"}</p><p className="ui-field-hint">Organisasi aktif diprovisi</p><span className="metric-strip metric-strip-brand" aria-hidden="true" /></div>
      <div className="ui-card metric-card grid gap-3"><div className="flex items-start justify-between gap-2"><p className="font-heading text-sm font-bold">Ditolak</p><Badge tone="danger">REJECTED</Badge></div><p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{rejected?.items.length ?? "—"}</p><p className="ui-field-hint">Tidak memberi akses</p><span className="metric-strip metric-strip-mix" aria-hidden="true" /></div>
    </section>

    <section className="ui-card grid gap-4">
      <div className="grid gap-1"><h2 className="text-lg">Antrean Pengajuan</h2><p className="ui-field-hint">Urut terbaru. Buka bukti brand (jika ada) lalu setujui atau tolak dengan catatan.</p></div>
      {pending === null ? <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman atau periksa akses staf ADMIN.</p></div>
      : <ApplicationReview applications={pendingItems} />}
      <p className="ui-field-hint flex items-start gap-2"><Icon name="shield" size={15} className="mt-0.5 flex-none text-[var(--color-brand)]" /> Bukti brand disimpan privat (bucket org-evidence) dan hanya dibuka lewat URL bertanda tangan 60 detik. Persetujuan/penolakan tercatat di audit.</p>
    </section>
  </div>;
}

export const instant = false;