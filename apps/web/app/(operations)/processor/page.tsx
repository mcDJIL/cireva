import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { RoleHome } from "@/components/auth/role-home";
import { requireRole } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Portal Pengolah",
};

export default async function ProcessorHomePage() {
  const viewer = await requireRole(["PROCESSOR"]);
  if (!viewer) return <AccessDenied />;
  const processors = viewer.memberships.filter(
    (membership) => membership.role === "PROCESSOR",
  );

  return (
    <RoleHome
      viewerName={viewer.displayName}
      viewerEmail={viewer.email}
      eyebrow="Portal pengolah"
      title="Batch pengolahan belum tersedia"
      description="Penerimaan batch, bukti pemulihan, dan hasil pengolahan akan muncul setelah batch dibuat oleh mitra."
    >
      <p className="text-sm text-zinc-700">
        Organisasi:{" "}
        <span className="font-medium">
          {processors.map((processor) => processor.orgName).join(", ") || "Belum ditugaskan"}
        </span>
      </p>
    </RoleHome>
  );
}

export const instant = false;
