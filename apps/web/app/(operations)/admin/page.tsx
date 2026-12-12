import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { RoleHome } from "@/components/auth/role-home";
import { requireRole } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Operasional Internal",
};

export default async function AdminHomePage() {
  const viewer = await requireRole(["REVIEWER", "ADMIN"]);
  if (!viewer) return <AccessDenied />;

  return (
    <RoleHome
      viewerName={viewer.displayName}
      viewerEmail={viewer.email}
      eyebrow="Operasional internal"
      title="Antrean review belum tersedia"
      description="Review kandidat AI, katalog, dan audit akan dibangun pada task berikutnya. Peran staff hanya dapat diberikan oleh admin melalui provisioning server-side."
    >
      <p className="text-sm text-zinc-700">
        Peran staff:{" "}
        <span className="font-medium">
          {viewer.staffRoles.length > 0 ? viewer.staffRoles.join(", ") : "Tidak ada"}
        </span>
      </p>
    </RoleHome>
  );
}

export const instant = false;
