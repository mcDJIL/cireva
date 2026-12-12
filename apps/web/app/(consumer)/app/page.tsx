import type { Metadata } from "next";
import { RoleHome } from "@/components/auth/role-home";
import { requireViewer } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Beranda Konsumen",
};

export default async function ConsumerHomePage() {
  const viewer = await requireViewer();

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
