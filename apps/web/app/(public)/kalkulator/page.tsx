import type { Metadata } from "next";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { SectionHead } from "@/components/public/section";
import { ImpactCalculator } from "@/components/public/calculator";
import { PublicShell } from "@/components/shell/public-shell";

export const metadata: Metadata = {
  title: "Kalkulator Dampak · Cireva",
};

const ECOSYSTEM = [
  {
    icon: "coins" as const,
    title: "Poin tercatat, bukan saldo",
    body: "Hasil estimasi memakai tarif demo yang sama dengan sistem. Poin final hanya muncul setelah mitra memverifikasi fisik dan ledger mencatat alokasi.",
    foot: "Insentif simulasi · bukan pembayaran",
  },
  {
    icon: "doc" as const,
    title: "Catatan verifikasi internal",
    body: "Riwayat klaim dan audit aktor membentuk data pendukung laporan internal. Tidak ada sertifikat digital resmi atau klaim ISO.",
    foot: "Bukan sertifikasi resmi",
  },
  {
    icon: "recycle" as const,
    title: "Daur ulang putaran tertutup",
    body: "Pemulihan dicatat per batch oleh pengolah dengan gram aktual dan selisih yang diungkap; tidak ada klaim pemulihan per botol.",
    foot: "Traceability dari ledger demo",
  },
] as const;

export default function KalkulatorPage() {
  return <PublicShell>
    <section className="panel-mint">
      <div className="ui-stack mx-auto w-full max-w-6xl items-center px-5 py-14 text-center lg:py-20">
        <Badge tone="demo">Simulator & kalkulator dampak sirkular</Badge>
        <h1 className="h-display max-w-3xl">Hitung kontribusi nyata dan <span className="gold-text">alokasi sirkular</span> Anda</h1>
        <p className="max-w-2xl ui-muted">Setiap kemasan yang disetorkan ke titik mitra tercatat sebagai gram terkumpul dan poin estimasi memakai tarif demo. Perhitungan berjalan lokal di peramban Anda.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <span className="ui-chip"><Icon name="gear" size={14} /> Tarif demo v1</span>
          <span className="ui-chip"><Icon name="scale" size={14} /> Bobot aktual oleh mitra</span>
          <span className="ui-chip"><Icon name="shield" size={14} /> Tanpa klaim karbon</span>
        </div>
      </div>
    </section>

    <section className="py-14">
      <div className="mx-auto w-full max-w-6xl px-5">
        <ImpactCalculator />
      </div>
    </section>

    <section className="panel-mint py-16">
      <div className="ui-stack mx-auto w-full max-w-6xl px-5">
        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
          <SectionHead align="start" eyebrow="Konektivitas ekosistem Cireva" title="Eksekusi hasil daur ulang tanpa friksi" />
          <p className="ui-muted text-sm">Semua metrik di sistem demo mengalir ke riwayat akun dan laporan brand yang tersedaksi; tidak ada integrasi dompet digital pada tahap ini.</p>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {ECOSYSTEM.map((item) => <article key={item.title} className="ui-card grid gap-3">
            <span className="leaf-mark" aria-hidden="true"><Icon name={item.icon} size={20} /></span>
            <h3 className="text-lg">{item.title}</h3>
            <p className="ui-muted text-sm">{item.body}</p>
            <p className="ui-field-hint mt-auto flex items-center gap-2"><Icon name="check" size={14} className="text-[var(--color-brand)]" /> {item.foot}</p>
          </article>)}
        </div>
      </div>
    </section>
  </PublicShell>;
}

export const instant = false;
