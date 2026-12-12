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
      description="Penerimaan batch dan pencatatan hasil pemulihan belum tersedia melalui tampilan ini."
    >
      <p className="ui-muted">
        Organisasi:{" "}
        <span className="font-medium">
          {processors.map((processor) => processor.orgName).join(", ") || "Belum ditugaskan"}
        </span>
      </p>
    </RoleHome>
  );
}

export const instant = false;
