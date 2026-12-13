import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { RoleHome } from "@/components/auth/role-home";
import { requireRole } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Portal Mitra",
};

export default async function PartnerHomePage() {
  const viewer = await requireRole(["PARTNER"]);
  if (!viewer) return <AccessDenied />;
  const partners = viewer.memberships.filter((membership) => membership.role === "PARTNER");

  return (
    <RoleHome
      viewerName={viewer.displayName}
      viewerEmail={viewer.email}
      eyebrow="Portal mitra"
      title="Antarmuka mitra dalam persiapan"
      description="Verifikasi QR, pemeriksaan fisik, penerimaan setoran, dan pengolahan batch belum tersedia melalui tampilan ini."
    >
      <p className="ui-muted">
        Organisasi:{" "}
        <span className="font-medium">
          {partners.map((partner) => partner.orgName).join(", ") || "Belum ditugaskan"}
        </span>
      </p>
    </RoleHome>
  );
}

export const instant = false;
