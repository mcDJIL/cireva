import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { RoleHome } from "@/components/auth/role-home";
import { requireRole } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Beranda Konsumen",
};

export default async function ConsumerHomePage() {
  const viewer = await requireRole(["CONSUMER"]);
  if (!viewer) return <AccessDenied />;

  return (
    <RoleHome
      viewerName={viewer.displayName}
      viewerEmail={viewer.email}
      eyebrow="Akun konsumen"
      title="Antarmuka konsumen dalam persiapan"
      description="Pemindaian, konfirmasi setoran, dan riwayat poin belum tersedia melalui tampilan ini."
    />
  );
}

export const instant = false;
