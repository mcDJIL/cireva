import type { Metadata } from "next";
import { RoleHome } from "@/components/auth/role-home";
import { requireViewer } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Dashboard Brand",
};

export default async function BrandHomePage() {
  const viewer = await requireViewer();
  const brands = viewer.memberships.filter((membership) => membership.role === "BRAND");

  return (
    <RoleHome
      viewerName={viewer.displayName}
      viewerEmail={viewer.email}
      eyebrow="Portal brand"
      title="Dashboard B2B belum tersedia"
      description="Data collected, berat aktual, alokasi insentif, dan status material akan muncul di sini setelah transaksi nyata tersedia."
    >
      <p className="text-sm text-zinc-700">
        Organisasi:{" "}
        <span className="font-medium">
          {brands.map((brand) => brand.orgName).join(", ") || "Belum ditugaskan"}
        </span>
      </p>
    </RoleHome>
  );
}

export const instant = false;
