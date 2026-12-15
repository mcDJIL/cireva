import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ScanWorkbench } from "@/components/consumer/scan-workbench";
import { Icon } from "@/components/public/icon";

export const metadata: Metadata = {
  title: "Pindai Kemasan",
};

export default async function ScanPage() {
  const viewer = await requireRole(["CONSUMER"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const { data } = await db.from("collection_points").select("id,name,address").eq("active", true).order("name");
  const points = (data ?? []).map((point) => ({ id: point.id, name: point.name, address: point.address }));

  return (
    <div className="mx-auto grid w-full max-w-6xl min-w-0 grid-cols-1 gap-5 sm:gap-6">
      <header className="animate-fade-up flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#ecfdf5] px-3 py-1 text-[0.625rem] font-bold tracking-[0.12em] text-[#006948] uppercase">
            <span className="size-1.5 rounded-full bg-[#10b981]" aria-hidden="true" /> Pindai kemasan · alur klaim
          </span>
          <h1 className="mt-3 font-heading text-[clamp(1.55rem,3.6vw,2.2rem)] leading-tight font-extrabold tracking-[-0.035em] text-[#131b2e]">
            Pindai Kemasan <span className="text-[#006948]">Kosmetik</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#3d4a42]">
            Ambil foto kemasan kosmetik atau botol kosong. AI visual menyarankan kandidat produk dari katalog produk; poin menjadi final setelah mitra memverifikasi fisik.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-[#e2ece6] bg-white px-4 py-2 shadow-[0_8px_20px_-16px_rgba(2,21,13,0.35)]">
          <span className="grid size-8 place-items-center rounded-full bg-[#ecfdf5] text-[#006948]" aria-hidden="true"><Icon name="scan" size={16} /></span>
          <span className="text-xs font-semibold text-[#3d4a42]">Foto &amp; QR diproses di server</span>
        </div>
      </header>
      <ScanWorkbench points={points} />
    </div>
  );
}

export const instant = false;
