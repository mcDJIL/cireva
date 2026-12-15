import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getClaim } from "@/lib/claims/service";
import { StatusChip } from "@/components/ui/status-chip";
import { ClaimTokenPanel } from "@/components/consumer/claim-token-panel";
import { DeepBanner, IconTile, Panel } from "@/components/consumer/ui";
import { Icon } from "@/components/public/icon";

export const metadata: Metadata = {
  title: "Detail Klaim",
};

const dateTime = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));

export default async function ClaimDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireRole(["CONSUMER"]);
  if (!viewer) return <AccessDenied />;
  const { id } = await params;
  const db = await createSupabaseServerClient();
  const claim = await getClaim(db, viewer.userId, id).catch(() => null);
  if (!claim) {
    return (
      <div className="mx-auto grid w-full max-w-3xl gap-5">
        <Panel className="grid justify-items-center gap-3 p-8 text-center">
          <IconTile icon="doc" tone="gold" size="lg" />
          <h1 className="font-heading text-xl font-extrabold tracking-[-0.02em] text-[#131b2e]">Klaim tidak ditemukan</h1>
          <p className="max-w-md text-sm leading-relaxed text-[#5c6b64]">Klaim mungkin milik akun lain atau telah dihapus dari sesi ini.</p>
          <Link href="/app/history" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#006948] px-5 py-2.5 text-sm font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#004f35]">Kembali ke Riwayat</Link>
        </Panel>
      </div>
    );
  }

  const rows = [
    { label: "Dibuat", value: `${dateTime(claim.created_at)} WIB` },
    { label: "Diperbarui", value: `${dateTime(claim.updated_at)} WIB` },
    ...(claim.expires_at ? [{ label: "Batas klaim", value: `${dateTime(claim.expires_at)} WIB` }] : []),
    { label: "Mode data", value: claim.is_demo ? "Demo · insentif simulasi" : "Bukan demo" },
  ];

  return (
    <div className="mx-auto grid w-full max-w-4xl gap-5 sm:gap-6">
      <DeepBanner
        eyebrow="Log sirkular & poin"
        title={<>Detail Klaim <span className="text-[#85f8c4]">#{claim.id.slice(0, 8)}</span></>}
        description="Pantau status klaim dan tampilkan QR setoran saat kemasan siap diserahkan ke petugas titik mitra."
      >
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip status={claim.status} />
          <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.6875rem] font-semibold text-[#c7e6d8]">Poin final hanya setelah verifikasi fisik</span>
        </div>
      </DeepBanner>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.05fr] lg:items-start">
        <Panel className="animate-fade-up grid gap-4 p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <IconTile icon="doc" tone="emerald" />
            <div>
              <h2 className="font-heading text-base font-bold text-[#131b2e]">Ringkasan Klaim</h2>
              <p className="text-xs text-[#5c6b64]">Data status dari ledger demo</p>
            </div>
          </div>
          <dl className="grid gap-2.5">
            {rows.map((row) => (
              <div key={row.label} className="flex flex-wrap items-center justify-between gap-2 rounded-[0.9rem] border border-[#e2ece6] bg-[#f8fbf9] px-3.5 py-2.5">
                <dt className="text-xs text-[#5c6b64]">{row.label}</dt>
                <dd className="text-xs font-semibold text-[#131b2e]">{row.value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-[0.6875rem] leading-relaxed text-[#5c6b64]">Titik setoran, produk, dan poin muncul setelah kandidat dikonfirmasi atau diterima mitra; data mentah foto tetap privat.</p>
          <Link href="/app/scan" className="inline-flex min-h-11 w-fit items-center gap-2 rounded-full bg-[#006948] px-5 py-2.5 text-sm font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#004f35]">
            <Icon name="scan" size={16} /> Pindai kemasan lain
          </Link>
        </Panel>

        <Panel className="animate-fade-up delay-100 grid gap-4 p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <IconTile icon="qr" tone="gold" />
            <div>
              <h2 className="font-heading text-base font-bold text-[#131b2e]">QR Setoran</h2>
              <p className="text-xs text-[#5c6b64]">Tunjukkan ke petugas mitra saat setor fisik</p>
            </div>
          </div>
          <ClaimTokenPanel claimId={claim.id} status={claim.status} />
        </Panel>
      </div>
    </div>
  );
}

export const instant = false;
