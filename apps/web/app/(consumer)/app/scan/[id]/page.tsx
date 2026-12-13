import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getClaim } from "@/lib/claims/service";
import { StatusChip } from "@/components/ui/status-chip";
import { ClaimTokenPanel } from "@/components/consumer/claim-token-panel";

export const metadata: Metadata = {
  title: "Detail Klaim",
};

export default async function ClaimDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireRole(["CONSUMER"]);
  if (!viewer) return <AccessDenied />;
  const { id } = await params;
  const db = await createSupabaseServerClient();
  const claim = await getClaim(db, viewer.userId, id).catch(() => null);
  if (!claim) {
    return <div className="role-home"><div className="ui-state"><p className="ui-state-title">Klaim tidak ditemukan</p><p className="ui-muted">Klaim mungkin milik akun lain atau telah dihapus dari sesi ini.</p><Link href="/app/history" className="ui-button ui-button-secondary w-fit">Kembali ke Riwayat</Link></div></div>;
  }

  return <div className="role-home">
    <header className="role-home-header">
      <p className="ui-muted">Klaim #{claim.id.slice(0, 8)}</p>
      <h1>Detail Klaim</h1>
      <StatusChip status={claim.status} />
    </header>
    <div className="ui-card grid gap-4">
      <dl className="grid gap-3 text-sm">
        <div className="flex justify-between gap-4"><dt className="ui-muted">Dibuat</dt><dd className="font-semibold">{new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(claim.created_at))} WIB</dd></div>
        <div className="flex justify-between gap-4"><dt className="ui-muted">Diperbarui</dt><dd className="font-semibold">{new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(claim.updated_at))} WIB</dd></div>
        {claim.expires_at ? <div className="flex justify-between gap-4"><dt className="ui-muted">Batas klaim</dt><dd className="font-semibold">{new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(claim.expires_at))} WIB</dd></div> : null}
        <div className="flex justify-between gap-4"><dt className="ui-muted">Demo</dt><dd className="font-semibold">{claim.is_demo ? "Ya · insentif simulasi" : "Tidak"}</dd></div>
      </dl>
      <p className="ui-field-hint">Titik setoran, produk, dan poin muncul setelah kandidat dikonfirmasi atau diterima mitra; data mentah foto tetap privat.</p>
    </div>
    <div className="ui-card grid gap-4">
      <h2 className="text-base">QR Setoran</h2>
      <ClaimTokenPanel claimId={claim.id} status={claim.status} />
    </div>
    <Link href="/app/scan" className="ui-button ui-button-primary w-fit">Pindai kemasan lain</Link>
  </div>;
}

export const instant = false;
