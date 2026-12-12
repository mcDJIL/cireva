import Link from "next/link";
import { LogoutButton } from "./logout-button";
import { PublicShell } from "@/components/shell/public-shell";
import { Card } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";

export function AccessDenied() {
  return (
    <PublicShell><div className="auth-content"><Card className="ui-stack">
      <h1>Akses ditolak</h1>
      <p className="ui-muted">
        Akun Anda tidak memiliki peran yang diperlukan untuk halaman ini.
      </p>
      <div className="ui-actions">
        <Link
          href="/auth/continue"
          className={buttonClass()}
        >
          Kembali ke halaman saya
        </Link>
        <LogoutButton />
      </div>
    </Card></div></PublicShell>
  );
}
