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
      title="Alur konsumen belum tersedia"
      description="Fondasi autentikasi dan peran sudah aktif. Pemindaian, klaim, QR, dan riwayat poin akan dibangun pada task berikutnya."
    />
  );
}

export const instant = false;
