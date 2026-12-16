import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/public/icon";
import { Reveal } from "@/components/public/reveal";
import { PortalMockup } from "@/components/public/visuals";
import { PublicShell } from "@/components/shell/public-shell";

export const metadata: Metadata = {
  title: "Bisnis B2B · Cireva",
  alternates: { canonical: "/bisnis" },
};

const CAPABILITIES = [
  {
    icon: "gear" as const,
    title: "Integrasi API terautentikasi",
    body: "Metrik, sirkulasi, dan detail batch brand tersedia lewat API terautentikasi sesi dengan kuota — sudah diterapkan pada backend.",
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

const DEMO_BRANDS = ["Aurelia", "Kirana Botanika", "Sarinah Labs", "Lumira", "Tanami"];

export default function BisnisPage() {
  return (
    <PublicShell>
      {/* HERO */}
      <section className="relative overflow-hidden bg-[linear-gradient(180deg,#eefaf4_0%,#faf8ff_60%,#faf8ff_100%)]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[28rem] bg-[radial-gradient(46rem_24rem_at_80%_0%,rgba(16,185,129,0.16),transparent_70%),radial-gradient(30rem_20rem_at_10%_20%,rgba(251,191,36,0.10),transparent_70%)]" aria-hidden="true" />
        <div className="relative mx-auto grid w-full max-w-7xl gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:gap-12 lg:py-20">
          <div className="grid min-w-0 gap-6">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-600/20 bg-white/85 px-3.5 py-1.5 font-heading text-[10px] font-bold tracking-[0.1em] text-brand uppercase shadow-sm backdrop-blur-sm sm:text-[11px]">
              <span className="size-1.5 rounded-full bg-brand animate-pulse-soft" aria-hidden="true" />
              Platform sirkularitas enterprise · B2B
            </span>
            <h1 className="max-w-xl font-heading text-[clamp(2.05rem,5.2vw,3.5rem)] leading-[1.05] font-extrabold tracking-[-0.035em] text-inkdark">
              Tuntaskan Kewajiban <span className="text-gradient-green">EPR</span> &amp; <span className="text-gradient-green">ESG</span> Perusahaan Anda
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-slate-500 sm:text-lg">
              Automasi pencatatan kemasan paskakonsumsi dari klaim terverifikasi hingga pemulihan gram, dengan pelaporan yang mengungkap batasan data secara jujur.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/login" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[linear-gradient(100deg,#00855d,#006948)] px-5 font-heading text-sm font-bold text-white shadow-[0_14px_30px_-10px_rgba(0,105,72,0.6)] transition-all duration-300 hover:-translate-y-0.5">
                Masuk portal brand <Icon name="arrow" size={15} />
              </Link>
              <Link href="/kemitraan" className="inline-flex min-h-12 items-center rounded-full border border-emerald-950/10 bg-white px-5 font-heading text-sm font-bold text-inkdark transition-all duration-300 hover:-translate-y-0.5 hover:border-brand/30 hover:text-brand">
                Ajukan kemitraan
              </Link>
            </div>

            <div className="mt-2 grid gap-2">
              <p className="text-[10px] font-bold tracking-[0.14em] text-slate-400 uppercase">Mitra · merek contoh</p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                {DEMO_BRANDS.map((name) => (
                  <span key={name} className="font-heading text-sm font-bold tracking-wide text-slate-400 transition-colors duration-300 hover:text-brand sm:text-base">
                    {name}
                  </span>
                ))}
              </div>
              <p className="text-[10px] text-slate-400">Merek contoh · belum ada kemitraan nyata.</p>
            </div>
          </div>

          <Reveal className="min-w-0" delay={120}>
            <div className="relative">
              <PortalMockup />
            </div>
          </Reveal>
        </div>
      </section>

      {/* CAPABILITIES */}
      <section className="bg-cream py-14 sm:py-20">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 sm:px-8">
          <Reveal className="mx-auto grid max-w-2xl justify-items-center gap-3 text-center">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-600/20 bg-emerald-50 px-3.5 py-1.5 font-heading text-[10px] font-bold tracking-[0.1em] text-brand uppercase">
              <Icon name="box" size={13} /> Kapabilitas enterprise
            </span>
            <h2 className="font-heading text-[clamp(1.75rem,4.2vw,2.5rem)] leading-[1.1] font-extrabold tracking-[-0.03em] text-inkdark">
              Infrastruktur Lengkap untuk <span className="text-gradient-green">Sirkularitas Skala Besar</span>
            </h2>
            <p className="text-sm leading-relaxed text-slate-500 sm:text-base">
              Menghubungkan operasional titik mitra, pemulihan pengolah, dan pelaporan brand dalam satu data model yang konsisten.
            </p>
          </Reveal>

          <div className="grid gap-4 md:grid-cols-3">
            {CAPABILITIES.map((item, index) => (
              <Reveal key={item.title} delay={index * 100}>
                <article className="group grid h-full gap-3 rounded-[1.75rem] border border-emerald-950/8 bg-white p-5 shadow-[0_18px_50px_-28px_rgba(2,18,12,0.25)] transition-all duration-500 hover:-translate-y-1.5 hover:border-emerald-600/25 hover:shadow-[0_26px_60px_-28px_rgba(0,105,72,0.35)] sm:p-6">
                  <span className="grid size-12 place-items-center rounded-2xl bg-[linear-gradient(145deg,#00855d,#006948)] text-white shadow-[0_10px_24px_-8px_rgba(0,105,72,0.55)] transition-transform duration-500 group-hover:rotate-6 group-hover:scale-105" aria-hidden="true">
                    <Icon name={item.icon} size={21} />
                  </span>
                  <h3 className="font-heading text-lg font-extrabold tracking-tight text-inkdark">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-slate-500">{item.body}</p>
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
                    {item.chips.map((chip) => (
                      <span key={chip} className="rounded-full border border-emerald-950/10 bg-[#f7faf9] px-2.5 py-1 text-[10px] font-semibold text-slate-600">{chip}</span>
                    ))}
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-softmint pb-16 sm:pb-20">
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
          <Reveal>
            <div className="relative grid gap-8 overflow-hidden rounded-[2rem] bg-[linear-gradient(150deg,#04160e_0%,#06231a_55%,#003826_100%)] p-6 text-[#f5fff7] shadow-[0_30px_70px_-30px_rgba(2,18,12,0.8)] sm:p-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
              <div className="relative grid gap-4">
                <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 font-heading text-[10px] font-bold tracking-[0.1em] text-[#a7f3d0] uppercase backdrop-blur-md">
                  <Icon name="shield" size={13} /> Solusi enterprise B2B
                </span>
                <h2 className="max-w-xl font-heading text-[clamp(1.75rem,4vw,2.4rem)] leading-[1.1] font-extrabold tracking-[-0.03em] text-white">
                  Siap Melihat Data <span className="text-gradient-gold">Return Rate</span> Perusahaan Anda?
                </h2>
                <p className="max-w-lg text-sm leading-relaxed text-[#a7f3d0] sm:text-base">
                  Akun brand diprovisi admin. Masuk untuk melihat metrik sesi, sirkulasi kemasan, dan alokasi insentif yang terekam dari klaim nyata.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Link href="/login" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[linear-gradient(100deg,#fbbf24,#f59e0b)] px-5 font-heading text-sm font-extrabold text-[#1a1203] shadow-[0_14px_30px_rgba(245,158,11,0.3)] transition-all duration-300 hover:-translate-y-0.5">
                    Masuk portal brand <Icon name="arrow" size={16} />
                  </Link>
                  <Link href="/kalkulator" className="inline-flex min-h-12 items-center rounded-full border border-white/15 bg-white/5 px-5 font-heading text-sm font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/10">
                    Coba kalkulator dampak
                  </Link>
                </div>
                <p className="text-[11px] text-emerald-100/65">Mengarah pada kepatuhan laporan internal · tanpa klaim sertifikasi resmi.</p>
              </div>

              <div className="relative rounded-[1.5rem] border border-white/12 bg-white/5 p-4 backdrop-blur-md sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-bold tracking-[0.12em] text-[#a7f3d0] uppercase">Contoh metrik brand</p>
                  <span className="rounded-full border border-[#fbbf24]/30 bg-[#fbbf24]/10 px-2 py-0.5 text-[9px] font-bold text-[#fbbf24]">AKTIF</span>
                </div>
                <p className="mt-2 font-heading text-3xl font-extrabold text-[#fbbf24] tabular-nums">+42,8%</p>
                <p className="text-[11px] text-[#a7f3d0]">Ilustrasi tren kumpulan klaim terverifikasi per kuartal — bukan data langsung.</p>
                <div className="mt-4 flex h-24 items-end gap-2" aria-hidden="true">
                  {[30, 42, 38, 55, 62, 58, 74, 90].map((height, index) => (
                    <span key={index} className={`bar-anim flex-1 rounded-t-md ${index === 7 ? "bg-gradient-to-t from-[#f59e0b] to-[#fcd34d]" : "bg-gradient-to-t from-[#006948] to-[#34d399]"}`} style={{ height: `${height}%`, animationDelay: `${index * 70}ms` }} />
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-[9px] text-[#95d3ba]">
                  <span>Q1</span><span>Q2</span><span>Q3</span><span>Q4</span>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </PublicShell>
  );
}

export const instant = false;
