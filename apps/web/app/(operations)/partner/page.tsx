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
      title="Verifikasi mitra belum tersedia"
      description="Pemindaian QR, pemeriksaan fisik, penimbangan, dan penerimaan klaim akan dibangun setelah alur klaim tersedia."
    >
      <p className="text-sm text-zinc-700">
        Organisasi:{" "}
        <span className="font-medium">
          {partners.map((partner) => partner.orgName).join(", ") || "Belum ditugaskan"}
        </span>
      </p>
    </RoleHome>
  );
}

export const instant = false;
