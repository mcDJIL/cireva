import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { AuthShell } from "@/components/auth/auth-shell";
import { LogoutButton } from "@/components/auth/logout-button";

export const metadata: Metadata = {
  title: "Akun tidak dapat dimuat",
};

export default function AuthErrorPage() {
  return (
    <AuthShell
      title="Akun tidak dapat dimuat"
      subtitle="Sesi aktif, tetapi akun belum dapat dibaca. Silakan coba masuk ulang."
    >
      <p className="ui-muted">
        Coba masuk ulang. Jika masalah berlanjut, hubungi admin dengan menyebutkan waktu
        kejadian; jangan mengirim kata sandi atau token.
      </p>
      <div className="ui-actions">
        <Link
          href="/login"
          className={buttonClass()}
        >
          Masuk ulang
        </Link>
        <LogoutButton />
      </div>
    </AuthShell>
  );
}
