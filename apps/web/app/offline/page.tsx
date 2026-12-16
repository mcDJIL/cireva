import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/public/icon";
import { PublicShell } from "@/components/shell/public-shell";

export const metadata: Metadata = {
  title: "Koneksi Terputus",
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <PublicShell>
      <section className="mx-auto grid w-full max-w-2xl place-items-center gap-6 px-5 py-24 text-center">
        <span className="grid size-16 place-items-center rounded-2xl bg-[var(--color-success-bg)] text-[var(--color-brand)]" aria-hidden="true">
          <Icon name="bolt" size={28} />
        </span>
        <div className="grid gap-2">
          <h1 className="font-heading text-3xl font-extrabold tracking-[-0.03em]">Koneksi terputus</h1>
          <p className="ui-muted text-pretty">
            Halaman ini belum tersedia offline. Halaman utama dan aset yang sudah pernah kamu buka tetap bisa diakses — sambungkan internet kembali untuk melanjutkan.
          </p>
        </div>
        <Link href="/" className="ui-button ui-button-primary w-fit">Coba halaman utama</Link>
      </section>
    </PublicShell>
  );
}

export const instant = false;
