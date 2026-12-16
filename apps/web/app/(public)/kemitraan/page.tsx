import type { Metadata } from "next";
import { getViewer } from "@/lib/auth/session";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { PublicShell } from "@/components/shell/public-shell";
import { PartnershipForm } from "@/components/public/partnership-form";

export const metadata: Metadata = {
  title: "Ajukan Kemitraan",
  description: "Ajukan diri sebagai mitra (pengepul & pengelola) atau brand. Pengajuan diverifikasi admin sebelum aktivasi.",
  alternates: { canonical: "/kemitraan" },
};

export default async function KemitraanPage() {
  const viewer = await getViewer().catch(() => null);
  const signedIn = !!viewer;

  return <PublicShell>
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-5 py-10 lg:grid-cols-2 lg:items-start lg:gap-8 lg:py-16">
      <aside className="hero-deep grid content-start gap-6 rounded-[var(--radius-card)] p-6 sm:p-10">
        <div className="grid gap-4">
          <Badge tone="demo">Kemitraan · verifikasi admin</Badge>
          <h1 className="h-display max-w-md text-[var(--color-on-dark)]">Ajukan diri sebagai mitra atau brand<span className="gold-text">.</span></h1>
          <p className="max-w-md text-[var(--color-muted-on-dark)]">Satu organisasi mitra bisa mengepul sekaligus mengolah kemasan dalam satu dashboard. Brand dapat mendaftar dengan bukti kepemilikan. Semua pengajuan ditinjau admin sebelum aktif.</p>
        </div>
        <ul className="grid gap-3">
          {[
            { icon: "recycle" as const, title: "Mitra (pengepul & pengelola)", body: "Verifikasi QR setoran, kelola batch, catat pemulihan — satu organisasi, satu alur." },
            { icon: "shield" as const, title: "Brand dengan bukti", body: "Unggah bukti kepemilikan brand; admin memverifikasi sebelum aktivasi." },
            { icon: "check" as const, title: "Tidak ada akses otomatis", body: "Pengajuan ≠ aktivasi. Admin menyetujui dan memprovisi akun/organisasi." },
          ].map((item) => <li key={item.title} className="stat-glass flex items-start gap-3">
            <span className="grid size-9 flex-none place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-brand)]" aria-hidden="true"><Icon name={item.icon} size={17} /></span>
            <span className="grid gap-0.5"><span className="font-heading text-sm font-bold text-[var(--color-on-dark)]">{item.title}</span><span className="ui-field-hint">{item.body}</span></span>
          </li>)}
        </ul>
      </aside>

      <section className="ui-card sm:p-8">
        <div className="grid gap-1">
          <h2 className="text-2xl">Formulir pengajuan</h2>
          <p className="ui-muted">Isi data organisasi/brand. Kami tidak meminta KTP, rekening, atau data bank.</p>
        </div>
        <div className="mt-6"><PartnershipForm signedIn={signedIn} /></div>
      </section>
    </div>
  </PublicShell>;
}

export const instant = false;