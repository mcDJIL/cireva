import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/public/icon";
import { ModuleExplorer } from "@/components/public/module-tabs";
import { Reveal } from "@/components/public/reveal";
import { PhoneMockup } from "@/components/public/visuals";
import { PublicShell } from "@/components/shell/public-shell";

export const metadata: Metadata = {
  title: "Fitur Bento · Cireva",
  alternates: { canonical: "/fitur" },
};

const BENCHMARK = [
  { parameter: "Pemilahan bahan", tradisional: "Manual, rawan salah pilah", cireva: "Kandidat AI + katalog; bahan dipastikan lewat ceklis mitra" },
  { parameter: "Waktu validasi kemasan", tradisional: "Antrean review manual bila ragu", cireva: "Kandidat detik-detik pertama; final setelah verifikasi fisik" },
  { parameter: "Insentif ekonomi", tradisional: "Sering lepas dari nilai nyata", cireva: "Tarif aktif terkunci saat konfirmasi (40 poin/42 g)" },
  { parameter: "Jejak data EPR", tradisional: "Catatan tersebar tanpa audit", cireva: "Ledger append-only + audit aktor" },
  { parameter: "Sisa formula kosmetik", tradisional: "Sering ditolak tanpa alasan", cireva: "Dinilai mitra via ceklis fisik; hasil diungkap jujur" },
] as const;

export default function FiturPage() {
  return (
    <PublicShell>
      {/* HERO */}
      <section className="relative overflow-hidden bg-cream pb-8 pt-14 sm:pb-10 sm:pt-20">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-[radial-gradient(48rem_22rem_at_50%_0%,rgba(16,185,129,0.14),transparent_70%)]" aria-hidden="true" />
        <div className="relative mx-auto grid w-full max-w-5xl justify-items-center gap-5 px-5 text-center sm:px-8">
          <div className="flex flex-wrap justify-center gap-2">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-600/20 bg-white px-3.5 py-1.5 font-heading text-[10px] font-bold tracking-[0.1em] text-brand uppercase shadow-sm sm:text-[11px]">
              <span className="size-1.5 rounded-full bg-brand animate-pulse-soft" aria-hidden="true" />
              Arsitektur modular sirkular · 5 modul
            </span>
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-amber-500/25 bg-amber-50 px-3.5 py-1.5 font-heading text-[10px] font-bold tracking-[0.1em] text-[#92400e] uppercase sm:text-[11px]">
              Cireva
            </span>
          </div>
          <h1 className="max-w-3xl font-heading text-[clamp(2rem,5.6vw,3.5rem)] leading-[1.06] font-extrabold tracking-[-0.035em] text-inkdark">
            Eksplorasi Matriks Bento. <span className="text-gradient-green">Teknologi di Balik Setiap Tetes &amp; Botol.</span>
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-500 sm:text-base">
            Dari pengenalan visual berbantu AI hingga pembagian alokasi yang jujur — inilah modul yang menjalankan ekonomi sirkular kemasan kosmetik, lengkap dengan batasannya.
          </p>
        </div>
      </section>

      {/* MODULES */}
      <section className="bg-[linear-gradient(180deg,#faf8ff_0%,#edf6f1_18%,#edf6f1_100%)] py-12 sm:py-16">
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
          <ModuleExplorer />
        </div>
      </section>

      {/* BENCHMARK */}
      <section className="bg-cream py-14 sm:py-20">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-7 px-5 sm:px-8">
          <Reveal className="grid gap-3 sm:max-w-3xl">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-600/20 bg-emerald-50 px-3.5 py-1.5 font-heading text-[10px] font-bold tracking-[0.1em] text-brand uppercase">
              <Icon name="chart" size={13} /> Benchmark &amp; efisiensi
            </span>
            <h2 className="font-heading text-[clamp(1.75rem,4.2vw,2.5rem)] leading-[1.1] font-extrabold tracking-[-0.03em] text-inkdark">
              Mengapa Pendekatan Cireva Berbeda Dari <span className="text-gradient-green">Daur Ulang Konvensional?</span>
            </h2>
            <p className="text-sm leading-relaxed text-slate-500 sm:text-base">
              Perbandingan kualitatif; tidak ada statistik pihak ketiga yang dipakai tanpa sumber.
            </p>
          </Reveal>

          <Reveal delay={100} className="min-w-0">
            <div className="w-full overflow-x-auto rounded-[1.75rem] border border-emerald-950/8 bg-white shadow-[0_20px_60px_-32px_rgba(2,18,12,0.3)]">
              <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                <caption className="sr-only">Perbandingan proses daur ulang konvensional dengan pendekatan Cireva (ilustrasi)</caption>
                <thead>
                  <tr className="bg-[#f7faf9] text-[10px] font-bold tracking-[0.1em] text-slate-500 uppercase">
                    <th scope="col" className="px-5 py-4">Parameter sirkular</th>
                    <th scope="col" className="px-5 py-4">Daur ulang tradisional</th>
                    <th scope="col" className="rounded-t-2xl bg-emerald-50 px-5 py-4 text-brand">Pendekatan Cireva</th>
                  </tr>
                </thead>
                <tbody>
                  {BENCHMARK.map((row) => (
                    <tr key={row.parameter} className="border-t border-emerald-950/8 transition-colors duration-200 hover:bg-[#fbfefc]">
                      <th scope="row" className="px-5 py-4 font-heading text-xs font-bold text-inkdark sm:text-sm">{row.parameter}</th>
                      <td className="px-5 py-4 text-xs text-slate-500 sm:text-sm">{row.tradisional}</td>
                      <td className="bg-emerald-50/60 px-5 py-4 text-xs font-semibold text-brand sm:text-sm">
                        <span className="flex items-start gap-2">
                          <Icon name="check" size={15} className="mt-0.5 flex-none" />
                          {row.cireva}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">Ilustrasi perbandingan kualitatif · bukan benchmark pihak ketiga.</p>
          </Reveal>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-softmint pb-16 sm:pb-20">
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
          <Reveal>
            <div className="relative grid gap-8 overflow-hidden rounded-[2rem] bg-[linear-gradient(150deg,#04160e_0%,#06231a_55%,#003826_100%)] p-6 text-[#f5fff7] shadow-[0_30px_70px_-30px_rgba(2,18,12,0.8)] sm:p-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
              <div className="relative grid gap-4">
                <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 font-heading text-[10px] font-bold tracking-[0.1em] text-[#a7f3d0] uppercase backdrop-blur-md">
                  <Icon name="spark" size={13} /> Revolusi ekonomi sirkular kosmetik
                </span>
                <h2 className="max-w-xl font-heading text-[clamp(1.75rem,4vw,2.4rem)] leading-[1.1] font-extrabold tracking-[-0.03em] text-white">
                  Siap Mencoba Pemindai Cireva Secara <span className="text-gradient-gold">Langsung?</span>
                </h2>
                <p className="max-w-lg text-sm leading-relaxed text-[#a7f3d0] sm:text-base">
                  Coba alur klaim konsumen sekarang, atau tinjau sisi B2B untuk memahami catatan data yang mengalir ke laporan brand.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Link href="/register" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[linear-gradient(100deg,#fbbf24,#f59e0b)] px-5 font-heading text-sm font-extrabold text-[#1a1203] shadow-[0_14px_30px_rgba(245,158,11,0.3)] transition-all duration-300 hover:-translate-y-0.5">
                    Buka Pemindai Cireva <Icon name="arrow" size={16} />
                  </Link>
                  <Link href="/bisnis" className="inline-flex min-h-12 items-center rounded-full border border-white/15 bg-white/5 px-5 font-heading text-sm font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/10">
                    Solusi Korporat (B2B)
                  </Link>
                </div>
                <p className="text-[11px] text-emerald-100/65">Tanpa unduhan · tanpa biaya admin · label data di setiap angka.</p>
              </div>
              <div className="relative flex justify-center">
                <div className="w-full max-w-[230px]"><PhoneMockup /></div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </PublicShell>
  );
}

export const instant = false;
