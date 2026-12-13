import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ScanWorkbench } from "@/components/consumer/scan-workbench";

export const metadata: Metadata = {
  title: "Pindai Kemasan",
};

export default async function ScanPage() {
  const viewer = await requireRole(["CONSUMER"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const { data } = await db.from("collection_points").select("id,name,address").eq("active", true).order("name");
  const points = (data ?? []).map((point) => ({ id: point.id, name: point.name, address: point.address }));

  return <div className="role-home">
    <header className="role-home-header">
      <p>Akun konsumen · demo</p>
      <h1>Pindai Kemasan</h1>
      <p className="ui-muted">Ambil foto kemasan kosmetik atau botol kosong. AI visual menyarankan kandidat produk dari katalog demo; poin menjadi final setelah mitra memverifikasi fisik.</p>
    </header>
    <ScanWorkbench points={points} />
  </div>;
}

export const instant = false;
