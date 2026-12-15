import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/public/icon";
import { MiniCalculator } from "@/components/public/mini-calculator";
import { Reveal } from "@/components/public/reveal";
import { FaqItem } from "@/components/public/section";
import { PhoneMockup, QrPhoto, ScanPhoto } from "@/components/public/visuals";
import { PublicShell } from "@/components/shell/public-shell";

export const metadata: Metadata = {
  title: "Cara Kerja · Cireva",
};

const HERO_CHIPS = [
  { icon: "scan" as const, title: "Kandidat AI + katalog", sub: "review manual bila ragu" },
  { icon: "lock" as const, title: "Klaim 24 jam", sub: "QR setoran 30 menit" },
  { icon: "shield" as const, title: "Poin final setelah fisik", sub: "tanpa poin sebelum terima" },
];

const STEPS = [
  {
    no: "01",
    label: "Langkah 01 · Pengenalan visual",
    title: "Pindai kemasan kosmetik secara presisi.",
    body: "Unggah foto kemasan dari kamera perangkat Anda. Layanan pengenalan visual menghasilkan kandidat SKU dari katalog aktif; bila keyakinan rendah atau tidak dikenal, klaim masuk antrean review manual. Tidak ada poin sebelum verifikasi fisik.",
    specs: [
      { hint: "Hasil", value: "Kandidat produk" },
      { hint: "Material", value: "dari katalog" },
      { hint: "Bila ragu", value: "Review manual" },
    ],
    foot: "Foto tersimpan privat · hash tercatat",
    visual: "scan",
  },
  {
    no: "02",
    label: "Langkah 02 · Konfirmasi & QR",
    title: "Konfirmasi klaim & tunjukkan QR ke petugas.",
    body: "Setelah kandidat disetujui, konfirmasi untuk mengunci tarif demo. Sistem menerbitkan QR berbatas waktu 30 menit yang bisa diterbitkan ulang selama klaim berlaku 24 jam; token lama otomatis dicabut.",
    specs: [
      { hint: "QR setoran", value: "TTL 30 menit" },
      { hint: "Masa klaim", value: "24 jam" },
      { hint: "Terbit ulang", value: "token lama dicabut" },
    ],
    foot: "Token mentah hanya tampil sekali",
    visual: "qr",
  },
  {
    no: "03",
    label: "Langkah 03 · Verifikasi fisik",
    title: "Verifikasi bobot & ceklis fisik mitra.",
    body: "Petugas mitra memindai QR, memeriksa kondisi kemasan lewat ceklis wajib, dan menimbang gram aktual. Poin dihitung dari tarif terkunci, bukan dari berat; lima entri ledger dan komitmen anggaran dicatat atomik dalam satu transaksi.",
    specs: [
      { hint: "Contoh botol", value: "42 g" },
      { hint: "Poin demo", value: "40 poin" },
      { hint: "Alokasi", value: "Rp1.000 (simulasi)" },
    ],
    foot: "Penolakan fisik tidak memberi poin",
    visual: "gauge",
  },
  {
    no: "04",
    label: "Langkah 04 · Klaim final",
    title: "Klaim final & alokasi insentif (simulasi).",
    body: "Setelah penerimaan fisik, status menjadi COLLECTED dengan poin final. Alokasi demo tercatat di ledger append-only: konsumen, mitra, pengolah, dan platform. Tidak ada pencairan tunai, e-wallet, atau emas di tahap ini.",
    specs: [
      { hint: "Status akhir", value: "COLLECTED" },
      { hint: "Poin", value: "final & tidak berubah" },
      { hint: "Pencairan", value: "tidak tersedia (demo)" },
    ],
    foot: "Riwayat poin dapat diunduh dari akun",
    visual: "ledger",
  },
] as const;

const FAQS = [
  {
    q: "Apakah botol kosmetik harus dicuci sebelum disetorkan?",
    a: "Kemasan sebaiknya kosong dan kering agar penimbangan akurat. Ceklis fisik mitra menilai kondisi; kemasan dengan residu minyak tetap dapat disetorkan dan dinilai oleh petugas, namun tidak dijanjikan hasil tertentu.",
  },
  {
    q: "Bagaimana jika petugas menolak klaim saya?",
    a: "Penolakan fisik adalah keputusan mitra yang terekam sebagai REJECTED beserta alasan kategorinya. QR terpakai dan klaim berakhir; tidak ada poin yang dihasilkan, dan sistem tidak menganggap itu keberhasilan.",
  },
  {
    q: "Berapa lama proses dari pindai ke poin final?",
    a: "Pindai dan konfirmasi hanya butuh beberapa menit. Poin final bergantung pada kunjungan Anda ke titik mitra selama klaim berlaku 24 jam; setelah verifikasi fisik, pencatatan terjadi seketika dalam satu transaksi.",
  },
  {
    q: "Apakah program ini berlaku di seluruh Indonesia?",
    a: "Belum. Direktori titik mitra masih demo terbatas. Halaman ini tidak mengklaim cakupan kota atau kemitraan nyata sebelum operasional aktif diumumkan.",
  },
] as const;

function StepVisual({ kind }: { kind: (typeof STEPS)[number]["visual"] }) {
  if (kind === "scan") {
    return (
      <div className="grid gap-3">
        <ScanPhoto className="min-h-44 sm:min-h-56" />
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl border border-emerald-950/8 bg-[#f7faf9] p-3">
            <p className="text-[9px] font-bold tracking-[0.1em] text-slate-400 uppercase">Keluaran</p>
            <p className="font-heading text-sm font-bold text-inkdark">Kandidat SKU</p>
          </div>
          <div className="rounded-2xl border border-emerald-950/8 bg-[#f7faf9] p-3">
            <p className="text-[9px] font-bold tracking-[0.1em] text-slate-400 uppercase">Bila ragu</p>
            <p className="font-heading text-sm font-bold text-inkdark">Review manual</p>
          </div>
        </div>
      </div>
    );
  }
  if (kind === "qr") {
    return (
      <div className="grid gap-3 sm:grid-cols-[auto_1fr] sm:items-center">
        <QrPhoto />
        <div className="grid gap-2">
          {[
            { label: "QR setoran", value: "30 menit", icon: "qr" as const },
            { label: "Masa klaim", value: "24 jam", icon: "lock" as const },
            { label: "Terbit ulang", value: "token lama dicabut", icon: "recycle" as const },
          ].map((row) => (
            <div key={row.label} className="flex items-center gap-3 rounded-2xl border border-emerald-950/8 bg-[#f7faf9] p-3">
              <span className="grid size-9 flex-none place-items-center rounded-xl bg-emerald-50 text-brand"><Icon name={row.icon} size={17} /></span>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-slate-400">{row.label}</p>
                <p className="font-heading text-sm font-bold text-inkdark">{row.value}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (kind === "gauge") {
    return (
      <div className="grid gap-3 sm:grid-cols-[auto_1fr] sm:items-center">
        <div className="mx-auto grid size-40 place-items-center rounded-full bg-[conic-gradient(#10b981_0_72%,#e2ece6_72%_100%)] p-4 sm:size-44" role="img" aria-label="Ilustrasi rasio bobot contoh 42 gram menjadi 40 poin demo">
          <div className="grid size-full place-items-center rounded-full bg-white text-center">
            <div>
              <p className="font-heading text-2xl font-extrabold text-inkdark">42 g</p>
              <p className="text-[10px] font-bold tracking-wide text-brand uppercase">→ 40 poin</p>
              <p className="text-[9px] text-slate-400">ilustrasi tarif demo</p>
            </div>
          </div>
        </div>
        <div className="grid gap-2">
          {[
            { label: "Status klaim", value: "Menunggu verifikasi", tone: "amber" },
            { label: "Ceklis fisik", value: "Wajib · oleh mitra", tone: "green" },
            { label: "Ledger", value: "5 entri atomik", tone: "green" },
          ].map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-950/8 bg-[#f7faf9] p-3">
              <span className="text-xs text-slate-500">{row.label}</span>
              <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${row.tone === "amber" ? "bg-amber-100 text-amber-800" : "bg-emerald-50 text-brand"}`}>
                {row.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="relative overflow-hidden rounded-2xl bg-[linear-gradient(155deg,#00855d,#006948_45%,#003826)] p-4 text-[#f5fff7] sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold tracking-[0.1em] text-[#a7f3d0] uppercase">Status klaim</p>
        <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[9px] font-bold">SIMULASI</span>
      </div>
      <p className="mt-2 font-heading text-2xl font-extrabold text-white">COLLECTED</p>
      <p className="text-xs text-emerald-50/75">Poin final setelah penerimaan fisik mitra</p>
      <div className="mt-4 grid gap-1.5">
        {[
          { label: "Poin konsumen", value: "40 poin" },
          { label: "Mitra", value: "Rp300" },
          { label: "Pengolah", value: "Rp200" },
          { label: "Platform", value: "Rp100" },
        ].map((row, index) => (
          <div key={row.label} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs" style={{ animationDelay: `${index * 80}ms` }}>
            <span className="text-[#a7f3d0]">{row.label}</span>
            <span className="font-heading font-bold tabular-nums">{row.value}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[10px] text-emerald-100/65">Alokasi demo Rp1.000 per 40 poin · bukan pembayaran.</p>
    </div>
  );
}

export default function CaraKerjaPage() {
  return (
    <PublicShell>
      {/* HERO */}
      <section className="relative overflow-hidden bg-cream pb-10 pt-14 sm:pb-14 sm:pt-20">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-[radial-gradient(46rem_22rem_at_50%_0%,rgba(16,185,129,0.14),transparent_70%)]" aria-hidden="true" />
        <div className="relative mx-auto grid w-full max-w-5xl justify-items-center gap-5 px-5 text-center sm:px-8">
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-600/20 bg-white px-3.5 py-1.5 font-heading text-[10px] font-bold tracking-[0.1em] text-brand uppercase shadow-sm sm:text-[11px]">
            <Icon name="recycle" size={13} /> Alur sirkular Cireva
          </span>
          <h1 className="max-w-3xl font-heading text-[clamp(2rem,5.6vw,3.5rem)] leading-[1.06] font-extrabold tracking-[-0.035em] text-inkdark">
            Empat Langkah Cerdas Mengubah Kemasan Menjadi <span className="text-gradient-green">Aset Tercatat.</span>
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-500 sm:text-base">
            Mengubah kemasan kosmetik bekas menjadi nilai sirkular dengan proses berjenjang: kandidat AI, konfirmasi pengguna, QR berbatas waktu, dan verifikasi fisik mitra.
          </p>
          <div className="mt-2 grid w-full gap-2 sm:grid-cols-3 sm:gap-3">
            {HERO_CHIPS.map((chip, index) => (
              <div
                key={chip.title}
                className="animate-fade-up flex items-center gap-3 rounded-2xl border border-emerald-950/8 bg-white/85 p-3 text-left shadow-[0_12px_30px_-20px_rgba(2,18,12,0.3)] backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-600/25"
                style={{ animationDelay: `${index * 100}ms` }}
              >
                <span className="grid size-9 flex-none place-items-center rounded-xl bg-emerald-50 text-brand"><Icon name={chip.icon} size={17} /></span>
                <div className="min-w-0">
                  <p className="font-heading text-xs font-bold text-inkdark">{chip.title}</p>
                  <p className="text-[10px] text-slate-500">{chip.sub}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* STEPS */}
      <section className="relative bg-[linear-gradient(180deg,#faf8ff_0%,#edf6f1_20%,#edf6f1_100%)] py-12 sm:py-16">
        <div className="mx-auto grid w-full max-w-5xl gap-5 px-5 sm:px-8">
          {STEPS.map((step, index) => (
            <Reveal key={step.no} delay={index * 60}>
              <article className="group relative grid gap-6 rounded-[2rem] border border-emerald-950/8 bg-white p-5 shadow-[0_20px_60px_-30px_rgba(2,18,12,0.25)] transition-all duration-500 hover:border-emerald-600/20 hover:shadow-[0_28px_70px_-30px_rgba(0,105,72,0.35)] sm:p-7 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:gap-8 lg:p-8">
                <div className="grid min-w-0 content-start gap-3.5">
                  <div className="flex items-center gap-3">
                    <span className="grid size-12 flex-none place-items-center rounded-2xl bg-[linear-gradient(145deg,#00855d,#006948)] font-heading text-lg font-extrabold text-white shadow-[0_10px_24px_-8px_rgba(0,105,72,0.6)] transition-transform duration-500 group-hover:scale-110">
                      {step.no}
                    </span>
                    <span className="text-[10px] font-bold tracking-[0.08em] text-brand uppercase sm:text-[11px]">{step.label}</span>
                  </div>
                  <h2 className="font-heading text-xl font-extrabold tracking-[-0.02em] text-inkdark sm:text-2xl">{step.title}</h2>
                  <p className="text-sm leading-relaxed text-slate-500">{step.body}</p>
                  <dl className="grid grid-cols-3 gap-2">
                    {step.specs.map((spec) => (
                      <div key={spec.hint} className="min-w-0 rounded-2xl border border-emerald-950/8 bg-[#f7faf9] p-2.5 sm:p-3">
                        <dt className="text-[9px] font-bold tracking-wide text-slate-400 uppercase">{spec.hint}</dt>
                        <dd className="mt-0.5 font-heading text-[11px] leading-snug font-bold text-inkdark sm:text-xs">{spec.value}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="flex items-start gap-2 text-[11px] font-semibold text-slate-500">
                    <Icon name="check" size={14} className="mt-0.5 flex-none text-brand" /> {step.foot}
                  </p>
                </div>
                <div className="min-w-0">
                  <StepVisual kind={step.visual} />
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      {/* MINI CALCULATOR */}
      <section className="bg-[linear-gradient(180deg,#edf6f1_0%,#ffffff_100%)] py-14 sm:py-20">
        <div className="mx-auto grid w-full max-w-6xl gap-6 px-5 sm:px-8">
          <Reveal className="mx-auto grid max-w-2xl justify-items-center gap-3 text-center">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-600/20 bg-emerald-50 px-3.5 py-1.5 font-heading text-[10px] font-bold tracking-[0.1em] text-brand uppercase">
              <Icon name="coins" size={13} /> Simulasi kalkulator sirkular
            </span>
            <h2 className="font-heading text-[clamp(1.75rem,4.2vw,2.5rem)] leading-[1.1] font-extrabold tracking-[-0.03em] text-inkdark">
              Hitung estimasi <span className="text-gradient-green">kemasan terkumpul</span> Anda
            </h2>
            <p className="text-sm leading-relaxed text-slate-500 sm:text-base">
              Estimasi gram dan poin memakai tarif demo 40 poin per botol 42 g. Bobot aktual selalu ditetapkan mitra saat verifikasi fisik.
            </p>
          </Reveal>
          <Reveal delay={120}>
            <MiniCalculator />
          </Reveal>
        </div>
      </section>

      {/* B2B SUPPORT */}
      <section className="bg-softmint py-14 sm:py-20">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 sm:px-8">
          <Reveal className="mx-auto grid max-w-2xl justify-items-center gap-3 text-center">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-600/20 bg-white px-3.5 py-1.5 font-heading text-[10px] font-bold tracking-[0.1em] text-brand uppercase">
              <Icon name="shield" size={13} /> Regulasi &amp; logistik
            </span>
            <h2 className="font-heading text-[clamp(1.75rem,4.2vw,2.5rem)] leading-[1.1] font-extrabold tracking-[-0.03em] text-inkdark">
              Dukungan kepatuhan yang <span className="text-gradient-green">jujur.</span>
            </h2>
            <p className="text-sm leading-relaxed text-slate-500 sm:text-base">
              Mengacu arah kebijakan pengolahan kemasan; Cireva menyediakan catatan data, bukan sertifikasi resmi.
            </p>
          </Reveal>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              { icon: "doc" as const, title: "API & pelaporan data", body: "Data klaim, batch, dan ledger tersedia via API terautentikasi untuk lampiran laporan internal brand.", foot: "Integrasi API →", href: "/bisnis" },
              { icon: "box" as const, title: "Logistik batch terstruktur", body: "Mitra menutup batch penerimaan; pengolah mencatat hasil pemulihan gram dengan selisih yang diungkap jujur.", foot: "Lihat alur batch →", href: "/fitur" },
              { icon: "shield" as const, title: "Catatan verifikasi internal", body: "Setiap penerimaan menyimpan aktor, tarif, dan audit demo. Tidak ada klaim ISO, LCA, atau lembaga pihak ketiga.", foot: "Baca batasan →", href: "/kalkulator" },
            ].map((card, index) => (
              <Reveal key={card.title} delay={index * 100}>
                <article className="group grid h-full gap-3 rounded-[1.75rem] border border-emerald-950/8 bg-white p-5 shadow-[0_16px_44px_-26px_rgba(2,18,12,0.22)] transition-all duration-500 hover:-translate-y-1 hover:border-emerald-600/25 sm:p-6">
                  <span className="grid size-11 place-items-center rounded-2xl bg-[#fbbf24]/20 text-[#92400e] transition-transform duration-500 group-hover:rotate-6" aria-hidden="true">
                    <Icon name={card.icon} size={20} />
                  </span>
                  <h3 className="font-heading text-lg font-extrabold tracking-tight text-inkdark">{card.title}</h3>
                  <p className="text-sm leading-relaxed text-slate-500">{card.body}</p>
                  <Link href={card.href} className="mt-auto inline-flex items-center gap-1 pt-1 text-xs font-bold text-brand transition-colors hover:text-emerald-700">
                    {card.foot}
                  </Link>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="bg-cream py-14 sm:py-20">
        <div className="mx-auto grid w-full max-w-4xl gap-6 px-5 sm:px-8">
          <Reveal className="mx-auto grid max-w-2xl justify-items-center gap-3 text-center">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-600/20 bg-white px-3.5 py-1.5 font-heading text-[10px] font-bold tracking-[0.1em] text-brand uppercase">
              <Icon name="leaf" size={13} /> Pertanyaan Anda terjawab
            </span>
            <h2 className="font-heading text-[clamp(1.75rem,4.2vw,2.5rem)] leading-[1.1] font-extrabold tracking-[-0.03em] text-inkdark">
              Pertanyaan Umum <span className="text-gradient-green">(FAQ)</span>
            </h2>
            <p className="text-sm leading-relaxed text-slate-500 sm:text-base">
              Seputar alur klaim, penolakan fisik, dan batasan demo.
            </p>
          </Reveal>
          <Reveal className="grid gap-3" delay={100}>
            {FAQS.map((faq, index) => (
              <FaqItem key={faq.q} question={faq.q} open={index === 0}>{faq.a}</FaqItem>
            ))}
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
                  <Icon name="spark" size={13} /> Teknologi green AI &amp; riset
                </span>
                <h2 className="max-w-xl font-heading text-[clamp(1.75rem,4vw,2.4rem)] leading-[1.1] font-extrabold tracking-[-0.03em] text-white">
                  Mulai Lindungi Bumi, Raih <span className="text-gradient-gold">Catatan Sirkular</span> Hari Ini.
                </h2>
                <p className="max-w-lg text-sm leading-relaxed text-[#a7f3d0] sm:text-base">
                  Cireva membuka dua jalur demo: konsumen memulai dari pindaian pertama, sedangkan brand meninjau antarmuka laporan B2B yang sepenuhnya berlabel simulasi.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Link href="/register" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[linear-gradient(100deg,#fbbf24,#f59e0b)] px-5 font-heading text-sm font-extrabold text-[#1a1203] shadow-[0_14px_30px_rgba(245,158,11,0.3)] transition-all duration-300 hover:-translate-y-0.5">
                    Buka Pemindai Demo <Icon name="arrow" size={16} />
                  </Link>
                  <Link href="/bisnis" className="inline-flex min-h-12 items-center rounded-full border border-white/15 bg-white/5 px-5 font-heading text-sm font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/10">
                    Konsultasi Perusahaan B2B
                  </Link>
                </div>
                <p className="text-[11px] text-emerald-100/65">Tanpa unduhan · tanpa biaya · insentif simulasi.</p>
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
