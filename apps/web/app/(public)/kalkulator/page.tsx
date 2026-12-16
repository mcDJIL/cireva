import type { Metadata } from "next";
import Link from "next/link";
import { ImpactCalculator } from "@/components/public/calculator";
import { Icon } from "@/components/public/icon";
import { Reveal } from "@/components/public/reveal";
import { PublicShell } from "@/components/shell/public-shell";

export const metadata: Metadata = {
  title: "Kalkulator Dampak · Cireva",
  alternates: { canonical: "/kalkulator" },
};

const ECOSYSTEM = [
  {
    icon: "coins" as const,
    title: "Poin tercatat, bukan saldo",
    body: "Hasil estimasi memakai tarif aktif yang sama dengan sistem. Poin final hanya muncul setelah mitra memverifikasi fisik dan ledger mencatat alokasi.",
    foot: "Insentif program",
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
    foot: "Traceability dari ledger",
  },
] as const;

export default function KalkulatorPage() {
  return (
    <PublicShell>
      {/* HERO */}
      <section className="relative overflow-hidden bg-[linear-gradient(180deg,#eefaf4_0%,#faf8ff_65%,#faf8ff_100%)] pb-8 pt-14 sm:pb-10 sm:pt-20">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-[radial-gradient(48rem_22rem_at_50%_0%,rgba(16,185,129,0.14),transparent_70%)]" aria-hidden="true" />
        <div className="relative mx-auto grid w-full max-w-5xl justify-items-center gap-5 px-5 text-center sm:px-8">
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-600/20 bg-white px-3.5 py-1.5 font-heading text-[10px] font-bold tracking-[0.1em] text-brand uppercase shadow-sm sm:text-[11px]">
            <Icon name="gear" size={13} /> Simulator &amp; kalkulator dampak sirkular
          </span>
          <h1 className="max-w-3xl font-heading text-[clamp(2rem,5.6vw,3.5rem)] leading-[1.06] font-extrabold tracking-[-0.035em] text-inkdark">
            Hitung Kontribusi Nyata dan <span className="text-gradient-green">Alokasi Sirkular</span> Anda
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-500 sm:text-base">
            Setiap kemasan yang disetorkan ke titik mitra tercatat sebagai gram terkumpul dan poin estimasi memakai tarif aktif. Perhitungan berjalan lokal di peramban Anda.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {[
              { icon: "gear" as const, label: "Tarif aktif v1" },
              { icon: "scale" as const, label: "Bobot aktual oleh mitra" },
              { icon: "shield" as const, label: "Tanpa klaim karbon" },
            ].map((chip) => (
              <span key={chip.label} className="inline-flex items-center gap-1.5 rounded-full border border-emerald-950/10 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 shadow-sm">
                <Icon name={chip.icon} size={13} className="text-brand" /> {chip.label}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* CALCULATOR */}
      <section className="bg-cream py-10 sm:py-14">
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
          <Reveal>
            <ImpactCalculator />
          </Reveal>
        </div>
      </section>

      {/* ECOSYSTEM */}
      <section className="bg-softmint py-14 sm:py-20">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 sm:px-8">
          <Reveal className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
            <div className="grid gap-3">
              <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-600/20 bg-white px-3.5 py-1.5 font-heading text-[10px] font-bold tracking-[0.1em] text-brand uppercase">
                <Icon name="recycle" size={13} /> Konektivitas ekosistem Cireva
              </span>
              <h2 className="font-heading text-[clamp(1.75rem,4.2vw,2.5rem)] leading-[1.1] font-extrabold tracking-[-0.03em] text-inkdark">
                Eksekusi Hasil Daur Ulang <span className="text-gradient-green">Tanpa Friksi</span>
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-slate-500">
              Semua metrik di sistem mengalir ke riwayat akun dan laporan brand yang tersedaksi; tidak ada integrasi dompet digital pada tahap ini.
            </p>
          </Reveal>

          <div className="grid gap-4 md:grid-cols-3">
            {ECOSYSTEM.map((item, index) => (
              <Reveal key={item.title} delay={index * 100}>
                <article className="group grid h-full gap-3 rounded-[1.75rem] border border-emerald-950/8 bg-white p-5 shadow-[0_18px_50px_-28px_rgba(2,18,12,0.25)] transition-all duration-500 hover:-translate-y-1.5 hover:border-emerald-600/25 sm:p-6">
                  <span className="grid size-11 place-items-center rounded-2xl bg-[#fbbf24]/20 text-[#92400e] transition-transform duration-500 group-hover:rotate-6 group-hover:scale-105" aria-hidden="true">
                    <Icon name={item.icon} size={20} />
                  </span>
                  <h3 className="font-heading text-lg font-extrabold tracking-tight text-inkdark">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-slate-500">{item.body}</p>
                  <p className="mt-auto flex items-start gap-2 border-t border-emerald-950/8 pt-3 text-[11px] font-semibold text-slate-500">
                    <Icon name="check" size={14} className="mt-0.5 flex-none text-brand" /> {item.foot}
                  </p>
                </article>
              </Reveal>
            ))}
          </div>

          <Reveal className="flex flex-wrap items-center justify-between gap-4 rounded-[1.75rem] border border-emerald-950/8 bg-white p-5 shadow-[0_18px_50px_-30px_rgba(2,18,12,0.25)] sm:p-6">
            <div className="grid gap-1">
              <p className="font-heading text-base font-extrabold text-inkdark">Sudah punya estimasi? Mulai alur klaim.</p>
              <p className="text-xs text-slate-500">Pindai kemasan, konfirmasi kandidat, lalu setor ke titik mitra. Poin final setelah verifikasi fisik.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/register" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[linear-gradient(100deg,#00855d,#006948)] px-5 font-heading text-sm font-bold text-white shadow-[0_14px_30px_-10px_rgba(0,105,72,0.6)] transition-all duration-300 hover:-translate-y-0.5">
                Daftar konsumen <Icon name="arrow" size={15} />
              </Link>
              <Link href="/cara-kerja" className="inline-flex min-h-11 items-center rounded-full border border-emerald-950/10 bg-white px-5 font-heading text-sm font-bold text-inkdark transition-all duration-300 hover:-translate-y-0.5 hover:border-brand/30 hover:text-brand">
                Lihat cara kerja
              </Link>
            </div>
          </Reveal>
        </div>
      </section>
    </PublicShell>
  );
}

export const instant = false;
