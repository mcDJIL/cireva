import Link from "next/link";
import { PublicShell } from "@/components/shell/public-shell";
import { buttonClass } from "@/components/ui/button";

export default function Home() {
  return (
    <PublicShell><div className="foundation-content ui-stack">
      <p className="ui-muted">Cireva · Demo</p>
      <h1>
        Circular Economy, Reimagined.
      </h1>
      <p className="ui-muted">Antarmuka Cireva sedang disiapkan. Masuk untuk mengakses ruang kerja akun Anda.</p>
      <div className="ui-actions">
        <Link
          href="/login"
          className={buttonClass()}
        >
          Masuk
        </Link>
        <Link
          href="/register"
          className={buttonClass("secondary")}
        >
          Daftar sebagai konsumen
        </Link>
      </div>
      <p className="ui-field-hint">Insentif pada demo berupa simulasi, bukan pembayaran.</p>
    </div></PublicShell>
  );
}
