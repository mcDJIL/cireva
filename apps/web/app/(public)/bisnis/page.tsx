import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { BarArt } from "@/components/public/art";
import { CTAButton, FictionalBrands, SectionHead } from "@/components/public/section";
import { PublicShell } from "@/components/shell/public-shell";

export const metadata: Metadata = {
  title: "Bisnis B2B · Cireva",
};

const CAPABILITIES = [
  {
    icon: "gear" as const,
    title: "Integrasi API terautentikasi",
    body: "Metrik, sirkulasi, dan detail batch brand tersedia lewat API terautentikasi sesi dengan kuota — sudah diterapkan pada backend demo.",
    chips: ["Sesi per anggota", "Kuota 60/menit", "DTO teredaksi"],
  },
  {
    icon: "chart" as const,
    title: "Telemetri batch real-time",
    body: "Pantau batch penerimaan mitra dan hasil pemulihan gram pengolah; cohort campuran dilaporkan jujur tanpa sebaran per-botol.",
    chips: ["Batch 1 brand+material", "Gram aktual", "Selisih diungkap"],
  },
  {
    icon: "doc" as const,
    title: "Ekspor data pendukung EPR",
    body: "Laporan CSV terbatas skopus dengan redaksi konsumen dan netralisasi formula, siap dilampirkan pada laporan internal. Bukan sertifikasi resmi.",
    chips: ["CSV berbatas skopus", "Tanpa PII", "Bukan sertifikasi"],
  },
] as const;

export default function BisnisPage() {
  return <PublicShell>
    <section className="panel-mint">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-14 lg:grid-cols-2 lg:items-center lg:py-20">
        <div className="grid gap-6">
          <Badge tone="demo">Platform sirkularitas enterprise · B2B</Badge>
          <h1 className="h-display max-w-xl">Tuntaskan kewajiban <span className="green-text">EPR</span> & <span className="green-text">ESG</span> perusahaan Anda</h1>
          <p className="ui-muted">Automasi pencatatan kemasan paskakonsumsi dari klaim terverifikasi hingga pemulihan gram, dengan pelaporan yang mengungkap batasan data secara jujur.</p>
          <FictionalBrands label="Mitra demo (merek fiktif)" names={["Aurelia", "Kirana Botanica", "Sarinah Labs", "Lumira", "Tanami"]} />
        </div>
        <div className="mockup-dark grid gap-4 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-[var(--color-on-dark)]">Pratinjau portal brand</p>
            <Badge tone="demo">Simulasi</Badge>
          </div>
          <dl className="grid grid-cols-3 gap-3">
            <div className="tile-dark"><dt className="ui-field-hint">Klaim diterima</dt><dd className="text-base font-bold tabular-nums">1.248</dd></div>
            <div className="tile-dark"><dt className="ui-field-hint">Kemasan (gram)</dt><dd className="text-base font-bold tabular-nums">52.4 kg</dd></div>
            <div className="tile-dark"><dt className="ui-field-hint">Batch pulih</dt><dd className="text-base font-bold tabular-nums">18</dd></div>
          </dl>
          <BarArt label="Aliran klaim terverifikasi (ilustrasi demo)" />
          <p className="ui-field-hint text-[var(--color-muted-on-dark)]">Angka ilustrasi; data nyata terisi setelah alur B2B aktif dan tidak pernah diklaim langsung.</p>
        </div>
      </div>
    </section>

    <section className="py-16">
      <div className="ui-stack mx-auto w-full max-w-6xl px-5">
        <SectionHead eyebrow="Kapabilitas enterprise" title="Infrastruktur data untuk sirkularitas skala besar" sub="Menghubungkan operasional titik mitra, pemulihan pengolah, dan pelaporan brand dalam satu data model yang konsisten." />
        <div className="grid gap-5 md:grid-cols-3">
          {CAPABILITIES.map((item) => <article key={item.title} className="ui-card grid gap-3">
            <span className="leaf-mark" aria-hidden="true"><Icon name={item.icon} size={20} /></span>
            <h3 className="text-lg">{item.title}</h3>
            <p className="ui-muted text-sm">{item.body}</p>
            <div className="mt-auto flex flex-wrap gap-2">{item.chips.map((chip) => <span key={chip} className="ui-chip">{chip}</span>)}</div>
          </article>)}
        </div>
      </div>
    </section>

    <section className="pb-16">
      <div className="hero-deep mx-auto grid w-full max-w-6xl gap-8 rounded-[var(--radius-card)] p-6 sm:p-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
        <div className="grid gap-4">
          <Badge tone="demo">Solusi enterprise B2B</Badge>
          <h2 className="h-section text-[var(--color-on-dark)]">Siap meninjau data sirkularitas perusahaan Anda?</h2>
          <p className="text-[var(--color-muted-on-dark)]">Akun brand diprovisi admin. Masuk untuk melihat metrik sesi, sirkulasi kemasan, dan alokasi insentif demo yang terekam dari klaim nyata.</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/login" className="ui-button ui-button-secondary">Masuk portal brand</Link>
            <CTAButton href="/kalkulator" variant="primary">Coba kalkulator dampak <Icon name="arrow" size={16} /></CTAButton>
          </div>
          <p className="ui-field-hint">Mengarah pada kepatuhan laporan internal · tanpa klaim sertifikasi resmi.</p>
        </div>
        <div className="tile-dark grid gap-3">
          <p className="text-[.6875rem] font-bold tracking-[.12em] text-[var(--color-muted-on-dark)] uppercase">Contoh metrik brand (simulasi)</p>
          <p className="text-2xl font-bold text-[var(--color-accent)] tabular-nums">+42,8%</p>
          <p className="ui-field-hint">ilustrasi tren kumpulan klaim terverifikasi per kuartal — bukan data langsung.</p>
          <BarArt label="Ilustrasi tren (simulasi)" />
        </div>
      </div>
    </section>
  </PublicShell>;
}

export const instant = false;
