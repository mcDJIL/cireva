import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/public/icon";
import { Reveal } from "@/components/public/reveal";
import { FaqItem } from "@/components/public/section";
import { BottlePhoto, PhoneMockup, PortalMockup, ScanPhoto } from "@/components/public/visuals";
import { PublicShell } from "@/components/shell/public-shell";

export const metadata: Metadata = {
  title: "Cireva · Circular Economy, Reimagined.",
  alternates: { canonical: "/" },
};

const APP_URL = process.env.APP_URL?.startsWith("http") ? process.env.APP_URL.replace(/\/$/, "") : "https://cireva.site";
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${APP_URL}/#organization`,
      name: "Cireva",
      url: APP_URL,
      description: "Platform ekonomi sirkular terverifikasi untuk kemasan skincare lokal.",
    },
    {
      "@type": "WebSite",
      "@id": `${APP_URL}/#website`,
      url: APP_URL,
      name: "Cireva",
      inLanguage: "id-ID",
      publisher: { "@id": `${APP_URL}/#organization` },
    },
  ],
};

const BENTO_MATERIALS = ["Kaca flint", "PET #1", "Tutup logam", "HDPE #2"] as const;

const STEPS = [
  {
    tag: "Langkah 01",
    icon: "scan" as const,
    title: "Pindai dalam hitungan detik",
    body: "Foto kemasan kosmetik bekas. AI visual menyarankan kandidat produk dan material dari katalog; hasil tidak pasti masuk antrean review manual.",
    foot: "Tanpa biaya pendaftaran",
  },
  {
    tag: "Langkah 02",
    icon: "qr" as const,
    title: "Konfirmasi & setor ke mitra",
    body: "Konfirmasi kandidat yang disetujui untuk mengunci tarif, lalu tunjukkan QR berbatas waktu 30 menit ke petugas titik mitra.",
    foot: "Tarif terkunci saat konfirmasi",
  },
  {
    tag: "Langkah 03",
    icon: "coins" as const,
    title: "Poin final setelah verifikasi fisik",
    body: "Mitra menimbang dan memeriksa fisik. Poin dan alokasi program dicatat atomik pada penerimaan; pencairan uang nyata tidak tersedia.",
    foot: "Tanpa pencairan tunai",
  },
] as const;

const FAQS = [
  {
    q: "Bagaimana AI memproses foto kemasan saya?",
    a: "Foto dikirim server ke layanan pengenalan visual dan menghasilkan kandidat SKU dari katalog aktif. Hasil AI adalah saran, bukan bukti; kepercayaan tidak ditampilkan sebagai persentase dan kandidat rendah keyakinan masuk review manual.",
  },
  {
    q: "Kapan poin saya menjadi final?",
    a: "Poin tertunda muncul setelah Anda mengonfirmasi kandidat dan membuat QR setoran. Poin final dicatat hanya setelah mitra memverifikasi fisik kemasan dengan timbangan dan ceklis wajib.",
  },
  {
    q: "Apakah insentif ini uang sungguhan?",
    a: "Bukan. Seluruh nilai poin dan rupiah adalah alokasi insentif ekonomi sirkular, bukan saldo, e-wallet, emas, atau pembayaran apa pun.",
  },
  {
    q: "Di kota mana titik mitra tersedia?",
    a: "Direktori titik pengumpulan mitra masih terbatas pada platform. Lokasi nyata akan diumumkan saat mitra operasional aktif; tidak ada klaim cakupan kota.",
  },
] as const;

const PARTNERS = ["Aurelia", "Kirana Botanika", "Sarinah Labs", "Lumira", "Tanami", "Aurelia", "Kirana Botanika", "Sarinah Labs", "Lumira", "Tanami"];

function Pill({ children, tone = "mint" }: { children: React.ReactNode; tone?: "mint" | "gold" | "dark" }) {
  const tones = {
    mint: "border-[#10b981]/25 bg-[#10b981]/10 text-[#006948]",
    gold: "border-[#fbbf24]/30 bg-[#fbbf24]/15 text-[#92400e]",
    dark: "border-white/15 bg-white/10 text-[#a7f3d0] backdrop-blur-md",
  } as const;
  return (
    <span className={`inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1.5 font-heading text-[10px] font-bold tracking-[0.08em] uppercase sm:text-[11px] ${tones[tone]}`}>
      {children}
    </span>
  );
}

export default function HomePage() {
  return (
    <PublicShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      {/* HERO */}
      <section className="relative overflow-hidden bg-[#04160e] text-[#f5fff7]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_34rem_at_85%_-10%,rgba(16,185,129,0.22),transparent_60%),radial-gradient(42rem_28rem_at_-10%_110%,rgba(251,191,36,0.14),transparent_55%),linear-gradient(135deg,#04160e_10%,#03150d_60%,#06231a_100%)]" aria-hidden="true" />

        <div className="relative mx-auto grid w-full max-w-7xl items-center gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12 lg:py-24">
          <div className="grid min-w-0 gap-6">
            <Pill tone="dark">
              <span className="size-1.5 rounded-full bg-[#85f8c4] animate-pulse-soft" aria-hidden="true" />
              Ekonomi sirkular berbasis AI · Cireva
            </Pill>
            <h1 className="max-w-2xl font-heading text-[clamp(2.25rem,6.2vw,3.875rem)] leading-[1.04] font-extrabold tracking-[-0.035em] text-white">
              Ubah Botol Kosong Menjadi <span className="text-gradient-gold drop-shadow-[0_2px_24px_rgba(245,158,11,0.35)]">Poin Bernilai.</span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-emerald-50/85 sm:text-lg">
              Pindai botol skincare, botol pipet, atau wadah minuman. AI visual menyarankan kandidat produk dari katalog, mitra memverifikasi fisik, dan alokasi insentif dicatat transparan di ledger.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/register"
                className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[linear-gradient(100deg,#fbbf24,#f59e0b)] px-6 font-heading text-sm font-extrabold text-[#1a1203] shadow-[0_14px_34px_rgba(245,158,11,0.35)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_44px_rgba(245,158,11,0.45)]"
              >
                <Icon name="scan" size={17} />
                Mulai Pindai Sekarang
                <Icon name="arrow" size={16} className="transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
              <Link
                href="/cara-kerja"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 font-heading text-sm font-bold text-[#e6fff1] backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/10"
              >
                Lihat cara kerja
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#a7f3d0]">
              <span className="flex items-center gap-2"><Icon name="check" size={14} className="text-[#85f8c4]" /> Tanpa unduhan</span>
              <span className="flex items-center gap-2"><Icon name="check" size={14} className="text-[#85f8c4]" /> QR setoran 30 menit</span>
              <span className="flex items-center gap-2"><Icon name="check" size={14} className="text-[#85f8c4]" /> Poin final setelah fisik</span>
            </div>
            <p className="text-[11px] text-emerald-100/55">
              Insentif program · poin final setelah penerimaan fisik · tanpa pencairan nyata.
            </p>
          </div>

          <div className="relative flex min-w-0 items-center justify-center py-4">
            <div className="pointer-events-none absolute hidden size-[19rem] rounded-full border border-emerald-400/15 sm:block sm:size-[24rem]" aria-hidden="true" />
            <div className="pointer-events-none absolute hidden size-[14rem] rounded-full border border-dashed border-emerald-400/20 animate-spin-slow sm:block sm:size-[18rem]" aria-hidden="true" />
            <PhoneMockup />
          </div>
        </div>

        {/* Fictional partner strip */}
        <div className="relative border-t border-emerald-400/10 bg-black/20 py-4 backdrop-blur-sm">
          <p className="mb-2 text-center text-[10px] font-bold tracking-[0.16em] text-[#95d3ba] uppercase">
            Mitra · merek contoh, belum ada kemitraan nyata
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-2 px-5">
            {PARTNERS.slice(0, 5).map((name, index) => (
              <span key={name} className="animate-fade-up font-heading text-sm font-bold tracking-wide text-white/50 sm:text-base" style={{ animationDelay: `${index * 90}ms` }}>
                {name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* BENTO */}
      <section className="relative overflow-hidden bg-cream py-16 sm:py-20">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(50rem_20rem_at_50%_0%,rgba(16,185,129,0.10),transparent_70%)]" aria-hidden="true" />
        <div className="relative mx-auto w-full max-w-7xl px-5 sm:px-8">
          <Reveal className="mx-auto grid max-w-3xl justify-items-center gap-4 text-center">
            <Pill>
              <Icon name="spark" size={13} /> Matriks bento daur ulang pintar
            </Pill>
            <h2 className="font-heading text-[clamp(1.85rem,4.4vw,2.5rem)] leading-[1.1] font-extrabold tracking-[-0.03em] text-inkdark">
              Dirancang untuk <span className="text-gradient-green">kepuasan nyata</span> &amp; <span className="text-gradient-gold">dampak terukur.</span>
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-500 sm:text-base">
              Setiap klaim divalidasi berjenjang: kandidat AI, konfirmasi pengguna, verifikasi fisik mitra, lalu catatan ledger. Tidak ada poin sebelum penerimaan fisik.
            </p>
            <div className="flex flex-wrap justify-center gap-2 text-[11px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-950/10 bg-white px-3 py-1.5"><Icon name="lock" size={12} className="text-brand" /> Foto kemasan privat</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-950/10 bg-white px-3 py-1.5"><Icon name="shield" size={12} className="text-brand" /> Ledger append-only</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-950/10 bg-white px-3 py-1.5"><Icon name="check" size={12} className="text-brand" /> Review manual bila ragu</span>
            </div>
          </Reveal>

          <div className="mt-10 grid gap-4 sm:mt-12 lg:grid-cols-12">
            {/* Big scan card */}
            <Reveal className="lg:col-span-7 lg:row-span-2">
              <article className="group grid h-full gap-4 rounded-[1.75rem] border border-emerald-950/8 bg-[linear-gradient(150deg,#ffffff_0%,#effaf4_100%)] p-5 shadow-[0_18px_50px_-24px_rgba(2,18,12,0.25)] transition-all duration-500 hover:-translate-y-1 hover:shadow-[0_24px_60px_-24px_rgba(0,105,72,0.35)] sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#006948] px-3 py-1 text-[10px] font-bold text-white"><Icon name="scan" size={12} /> Kandidat AI</span>
                  <span className="rounded-full border border-emerald-950/10 bg-white px-3 py-1 text-[10px] font-semibold text-slate-500">Review manual bila ragu</span>
                </div>
                <h3 className="font-heading text-xl font-extrabold tracking-tight text-inkdark sm:text-2xl">Pengenalan visual berbantu AI</h3>
                <p className="text-sm leading-relaxed text-slate-500">
                  Model mengenali bentuk dan warna kemasan lalu menyarankan SKU dari katalog aktif. Model tidak membuktikan bahan, berat, atau keaslian; mitra yang menimbang dan memeriksa fisik.
                </p>
                <ScanPhoto className="min-h-44 sm:min-h-56" />
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {BENTO_MATERIALS.map((material, index) => (
                    <li key={material} className="rounded-2xl border border-emerald-950/8 bg-white/80 p-3 transition-colors duration-300 group-hover:border-emerald-600/20">
                      <p className="text-[9px] font-bold tracking-[0.12em] text-slate-400 uppercase">Material {String(index + 1).padStart(2, "0")}</p>
                      <p className="mt-0.5 font-heading text-xs font-bold text-inkdark sm:text-sm">{material}</p>
                    </li>
                  ))}
                </ul>
              </article>
            </Reveal>

            {/* Incentive card */}
            <Reveal className="lg:col-span-5" delay={100}>
              <article className="group grid h-full gap-3 rounded-[1.75rem] border border-amber-500/15 bg-[linear-gradient(150deg,#fffaf0_0%,#fff4df_100%)] p-5 shadow-[0_18px_50px_-24px_rgba(146,64,14,0.25)] transition-all duration-500 hover:-translate-y-1 hover:shadow-[0_24px_60px_-24px_rgba(245,158,11,0.35)] sm:p-6">
                <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#fbbf24]/20 px-3 py-1 text-[10px] font-bold text-[#92400e]"><Icon name="coins" size={12} /> Insentif program</span>
                <h3 className="font-heading text-xl font-extrabold tracking-tight text-inkdark">Ubah sampah menjadi poin bernilai</h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  Tarif aktif terkunci saat konfirmasi: 40 poin per botol 42 g dengan alokasi Rp1.000 (400 konsumen · 300 mitra · 200 pengolah · 100 platform).
                </p>
                <div className="flex items-center gap-4">
                  <BottlePhoto className="size-24 shrink-0 sm:size-28" />
                  <div className="min-w-0">
                    <p className="font-heading text-2xl font-extrabold text-inkdark tabular-nums">1 botol ≈ 40 poin</p>
                    <p className="mt-1 text-xs text-slate-500">Alokasi insentif program.</p>
                    <Link href="/kalkulator" className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-brand transition-colors hover:text-emerald-700">
                      Hitung estimasi <Icon name="arrow" size={14} className="transition-transform duration-300 group-hover:translate-x-1" />
                    </Link>
                  </div>
                </div>
              </article>
            </Reveal>

            {/* Telemetry card */}
            <Reveal className="lg:col-span-5" delay={200}>
              <article className="group grid h-full gap-3 rounded-[1.75rem] border border-emerald-950/8 bg-white p-5 shadow-[0_18px_50px_-24px_rgba(2,18,12,0.18)] transition-all duration-500 hover:-translate-y-1 hover:shadow-[0_24px_60px_-24px_rgba(0,105,72,0.3)] sm:p-6">
                <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[10px] font-bold text-brand"><Icon name="chart" size={12} /> Telemetri</span>
                <h3 className="font-heading text-xl font-extrabold tracking-tight text-inkdark">Kemasan terpantau, bukan janji karbon</h3>
                <p className="text-sm leading-relaxed text-slate-500">
                  Klaim terkumpul dan gram terpulihkan dicatat terpisah; laporan dampak mengikuti data nyata, bukan angka pemasaran.
                </p>
                <div className="mt-auto flex h-16 items-end gap-1.5" aria-hidden="true">
                  {[38, 55, 47, 70, 62, 92].map((height, index) => (
                    <span key={index} className={`bar-anim flex-1 rounded-t-md ${index === 5 ? "bg-gradient-to-t from-[#f59e0b] to-[#fcd34d]" : "bg-gradient-to-t from-[#006948] to-[#34d399]"}`} style={{ height: `${height}%`, animationDelay: `${index * 80}ms` }} />
                  ))}
                </div>
                <p className="text-[10px] text-slate-400">Ilustrasi antarmuka, bukan metrik langsung.</p>
              </article>
            </Reveal>

            {/* Three small cards */}
            {[
              {
                icon: "pin" as const,
                title: "Titik setor mitra",
                body: "Direktori titik pengumpulan mitra ditampilkan dari direktori mitra. Lokasi nyata diumumkan saat operasional aktif.",
                chips: ["Direktori mitra"],
                tone: "mint",
              },
              {
                icon: "scale" as const,
                title: "Verifikasi fisik tanpa ragu",
                body: "Petugas mitra memeriksa kondisi kemasan dan menimbang gram aktual sebelum status COLLECTED tercatat.",
                chips: ["QR petugas", "Timbangan mitra", "Ceklis wajib"],
                tone: "white",
              },
              {
                icon: "doc" as const,
                title: "Catatan pendukung EPR",
                body: "Riwayat klaim, batch, dan ledger append-only menyiapkan data pendukung laporan EPR. Bukan sertifikasi resmi.",
                chips: ["Ledger append-only", "Audit"],
                tone: "mint",
              },
            ].map((card, index) => (
              <Reveal key={card.title} className="lg:col-span-4" delay={index * 100}>
                <article className={`group grid h-full gap-3 rounded-[1.75rem] border border-emerald-950/8 p-5 shadow-[0_16px_44px_-26px_rgba(2,18,12,0.2)] transition-all duration-500 hover:-translate-y-1 hover:border-emerald-600/25 sm:p-6 ${card.tone === "mint" ? "bg-[linear-gradient(150deg,#ffffff,#f0faf5)]" : "bg-white"}`}>
                  <span className="grid size-11 place-items-center rounded-2xl bg-[#fbbf24]/20 text-[#92400e] transition-transform duration-500 group-hover:rotate-6 group-hover:scale-105" aria-hidden="true">
                    <Icon name={card.icon} size={20} />
                  </span>
                  <h3 className="font-heading text-lg font-extrabold tracking-tight text-inkdark">{card.title}</h3>
                  <p className="text-sm leading-relaxed text-slate-500">{card.body}</p>
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                    {card.chips.map((chip) => (
                      <span key={chip} className="rounded-full border border-emerald-950/10 bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-600">{chip}</span>
                    ))}
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* STEPS */}
      <section className="bg-[linear-gradient(180deg,#faf8ff_0%,#ffffff_45%,#edf6f1_100%)] py-16 sm:py-20">
        <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
          <Reveal className="mx-auto grid max-w-3xl justify-items-center gap-4 text-center">
            <Pill>Pengalaman pengguna mulus</Pill>
            <h2 className="font-heading text-[clamp(1.85rem,4.4vw,2.5rem)] leading-[1.12] font-extrabold tracking-[-0.03em] text-inkdark">
              Tiga langkah dari meja rias ke <span className="text-gradient-green">poin insentif.</span>
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-500 sm:text-base">
              Alur vertikal dari pindaian hingga penerimaan fisik oleh mitra.
            </p>
          </Reveal>

          <ol className="relative mt-10 grid gap-5 sm:mt-12 lg:grid-cols-3">
            <span className="pointer-events-none absolute left-[16%] right-[16%] top-12 hidden border-t-2 border-dashed border-emerald-900/10 lg:block" aria-hidden="true" />
            {STEPS.map((step, index) => (
              <Reveal key={step.tag} delay={index * 120}>
                <li className="group relative grid h-full gap-3 rounded-[1.75rem] border border-emerald-950/8 bg-white p-5 shadow-[0_18px_50px_-26px_rgba(2,18,12,0.22)] transition-all duration-500 hover:-translate-y-1.5 hover:border-emerald-600/25 hover:shadow-[0_26px_60px_-26px_rgba(0,105,72,0.35)] sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <span className="grid size-12 place-items-center rounded-2xl bg-[linear-gradient(145deg,#00855d,#006948)] text-white shadow-[0_10px_24px_-8px_rgba(0,105,72,0.6)] transition-transform duration-500 group-hover:scale-110" aria-hidden="true">
                      <Icon name={step.icon} size={21} />
                    </span>
                    <span className="rounded-full bg-emerald-50 px-3 py-1 font-heading text-[10px] font-bold tracking-[0.08em] text-brand uppercase">{step.tag}</span>
                  </div>
                  <h3 className="font-heading text-lg font-extrabold tracking-tight text-inkdark">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-slate-500">{step.body}</p>
                  <p className="mt-auto flex items-center gap-2 border-t border-emerald-950/8 pt-3 text-xs font-semibold text-slate-500">
                    <Icon name="check" size={14} className="flex-none text-brand" /> {step.foot}
                  </p>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* B2B + CTA */}
      <section className="bg-softmint py-16 sm:py-20">
        <div className="mx-auto grid w-full max-w-7xl gap-5 px-5 sm:px-8 lg:grid-cols-2">
          <Reveal>
            <article className="relative grid h-full content-start gap-5 overflow-hidden rounded-[2rem] bg-[linear-gradient(160deg,#06231a_0%,#03150e_100%)] p-5 text-[#f5fff7] shadow-[0_30px_70px_-30px_rgba(2,18,12,0.8)] sm:p-8">
              <Pill tone="dark">Telemetri B2B perusahaan</Pill>
              <h2 className="max-w-lg font-heading text-[clamp(1.6rem,3.2vw,2.1rem)] leading-[1.14] font-extrabold tracking-[-0.025em] text-white">
                Tuntaskan Siklus Extended Producer Responsibility (EPR).
              </h2>
              <p className="max-w-lg text-sm leading-relaxed text-[#a7f3d0]">
                Kanvas laporan B2B mengikuti data nyata: klaim terverifikasi, batch, dan pemulihan gram — tanpa angka karbon yang belum tervalidasi metodologi.
              </p>
              <PortalMockup compact />
              <div className="flex flex-wrap gap-3">
                <Link href="/bisnis" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#85f8c4] px-5 font-heading text-sm font-bold text-[#04160e] transition-all duration-300 hover:-translate-y-0.5 hover:bg-white">
                  Akses B2B <Icon name="arrow" size={15} />
                </Link>
                <Link href="/kalkulator" className="inline-flex min-h-11 items-center rounded-full border border-white/15 bg-white/5 px-5 font-heading text-sm font-bold text-[#e6fff1] transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/10">
                  Kalkulator dampak
                </Link>
              </div>
            </article>
          </Reveal>

          <Reveal delay={120}>
            <article className="relative grid h-full content-start gap-4 overflow-hidden rounded-[2rem] bg-[linear-gradient(155deg,#00855d_0%,#006948_45%,#003826_100%)] p-5 text-center text-[#f5fff7] shadow-[0_30px_70px_-30px_rgba(0,105,72,0.8)] sm:p-8">
              <Pill tone="dark">Onboarding instan</Pill>
              <h2 className="mx-auto max-w-lg font-heading text-[clamp(1.6rem,3.2vw,2.1rem)] leading-[1.14] font-extrabold tracking-[-0.025em] text-white">
                Siap mengubah meja rias Anda menjadi catatan sirkular?
              </h2>
              <p className="mx-auto max-w-md text-sm leading-relaxed text-emerald-50/85">
                Coba alur klaim: pindai kemasan, konfirmasi kandidat, setor ke mitra, dan pantau poin final. Tidak ada unduhan, tanpa pencairan nyata.
              </p>
              <div className="mx-auto w-full max-w-[220px] py-2">
                <PhoneMockup />
              </div>
              <div className="flex flex-wrap justify-center gap-3">
                <Link href="/register" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[linear-gradient(100deg,#fbbf24,#f59e0b)] px-5 font-heading text-sm font-extrabold text-[#1a1203] shadow-[0_12px_30px_rgba(0,0,0,0.25)] transition-all duration-300 hover:-translate-y-0.5">
                  Daftar konsumen <Icon name="arrow" size={15} />
                </Link>
                <Link href="/login" className="inline-flex min-h-11 items-center rounded-full border border-white/20 bg-white/10 px-5 font-heading text-sm font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/20">
                  Masuk
                </Link>
              </div>
              <p className="text-[11px] text-emerald-100/65">Dipandu 4 langkah · data transparan · data kemasan privat.</p>
            </article>
          </Reveal>
        </div>
      </section>

      {/* FAQ */}
      <section className="bg-cream py-16 sm:py-20">
        <div className="mx-auto grid w-full max-w-7xl gap-8 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-10">
          <Reveal className="grid content-start gap-5">
            <Pill>Pertanyaan umum</Pill>
            <h2 className="font-heading text-[clamp(1.85rem,4.4vw,2.5rem)] leading-[1.1] font-extrabold tracking-[-0.03em] text-inkdark">
              Pertanyaan yang <span className="text-gradient-green">sering diajukan</span>
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-slate-500 sm:text-base">
              Segala hal tentang alur klaim, verifikasi fisik, dan batasan sistem.
            </p>
            <div className="relative mt-2 grid gap-3 overflow-hidden rounded-[1.75rem] bg-[linear-gradient(150deg,#04160e,#06231a)] p-5 text-[#f5fff7] sm:p-6">
              <h3 className="font-heading text-lg font-extrabold">Punya pertanyaan lain?</h3>
              <p className="text-sm leading-relaxed text-[#a7f3d0]">
                Tim Cireva siap menjelaskan batasan sistem: mana data transaksi dan apa yang belum tersedia.
              </p>
              <Link href="/login" className="inline-flex min-h-11 w-fit items-center gap-2 rounded-full border border-white/15 bg-white/10 px-5 font-heading text-sm font-bold text-white backdrop-blur-md transition-all duration-300 hover:bg-white/20">
                Hubungi lewat kanal akun <Icon name="arrow" size={15} />
              </Link>
              <p className="flex items-center gap-2 border-t border-white/10 pt-3 text-[11px] text-[#a7f3d0]">
                <Icon name="shield" size={14} className="flex-none" /> Tanpa data bank &amp; KTP · kemasan tetap privat
              </p>
            </div>
          </Reveal>

          <Reveal className="grid content-start gap-3" delay={120}>
            {FAQS.map((faq, index) => (
              <FaqItem key={faq.q} question={faq.q} open={index === 0}>{faq.a}</FaqItem>
            ))}
          </Reveal>
        </div>
      </section>
    </PublicShell>
  );
}

export const instant = false;
