import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { RoleHome } from "@/components/auth/role-home";
import { requireRole } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Dashboard Brand",
};

export default async function BrandHomePage() {
  const viewer = await requireRole(["BRAND"]);
  if (!viewer) return <AccessDenied />;
  const brands = viewer.memberships.filter((membership) => membership.role === "BRAND");

  return (
    <RoleHome
      viewerName={viewer.displayName}
      viewerEmail={viewer.email}
      eyebrow="Portal brand"
      title="Dashboard brand dalam persiapan"
      description="Tampilan sirkulasi, berat aktual, dan alokasi insentif belum tersedia di halaman ini."
    >
      <p className="ui-muted">
        Organisasi:{" "}
        <span className="font-medium">
          {brands.map((brand) => brand.orgName).join(", ") || "Belum ditugaskan"}
        </span>
      </p>
    </RoleHome>
  );
}

export const instant = false;
