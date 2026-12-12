import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { LogoutButton } from "@/components/auth/logout-button";

export const metadata: Metadata = {
  title: "Akun tidak dapat dimuat",
};

export default function AuthErrorPage() {
  return (
    <AuthShell
      title="Akun tidak dapat dimuat"
      subtitle="Sesi aktif, tetapi profil atau peran tidak dapat dibaca. Ini biasanya berarti migrasi database belum diterapkan."
    >
      <p className="text-sm leading-relaxed text-zinc-600">
        Coba masuk ulang. Jika masalah berlanjut, hubungi admin dengan menyebutkan waktu
        kejadian; jangan mengirim kata sandi atau token.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/login"
          className="rounded-lg bg-emerald-800 px-3 py-2 text-sm font-medium text-white transition hover:bg-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/30"
        >
          Masuk ulang
        </Link>
        <LogoutButton />
      </div>
    </AuthShell>
  );
}
