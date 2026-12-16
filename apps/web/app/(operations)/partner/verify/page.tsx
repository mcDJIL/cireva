import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { Icon } from "@/components/public/icon";
import { DeepBanner } from "@/components/consumer/ui";
import { VerifyWorkbench } from "@/components/partner/verify-workbench";

export const metadata: Metadata = { title: "Verifikasi QR" };

export default async function VerifyPage() {
  const viewer = await requireRole(["PARTNER"]);
  if (!viewer) return <AccessDenied />;

  return <div className="mx-auto grid w-full max-w-6xl min-w-0 grid-cols-1 gap-5 sm:gap-6">
    <DeepBanner
      eyebrow="Verifikasi fisik · satu klaim satu item"
      title={<>Verifikasi &amp; <span className="text-[#85f8c4]">Penerimaan Setoran</span></>}
      description="Buka QR konsumen, periksa kemasan, timbang gram aktual, lalu terima atau tolak. Poin final, lima catatan ledger, dan komitmen anggaran ditulis atomik server setelah Anda mengonfirmasi."
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.6875rem] font-semibold text-[#e6fff2] backdrop-blur">
          <Icon name="qr" size={14} className="text-[#85f8c4]" /> QR TTL 30 menit
        </span>
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.6875rem] font-semibold text-[#e6fff2] backdrop-blur">
          <Icon name="scale" size={14} className="text-[#fbbf24]" /> Berat aktual ditimbang petugas
        </span>
        <span className="inline-flex items-center gap-2 rounded-full border border-[#fbbf2455] bg-[#fbbf241f] px-3 py-1 text-[0.6875rem] font-semibold text-[#fde68a] backdrop-blur">
          Tanpa poin sebelum diterima
        </span>
      </div>
    </DeepBanner>
    <VerifyWorkbench />
  </div>;
}

export const instant = false;