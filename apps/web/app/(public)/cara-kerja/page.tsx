import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { GaugeArt, PhoneArt, QrArt, ScanArt } from "@/components/public/art";
import { CTAButton, Chip, FaqItem, SectionHead } from "@/components/public/section";
import { PublicShell } from "@/components/shell/public-shell";

export const metadata: Metadata = {
  title: "Cara Kerja · Cireva",
};

const HERO_CHIPS = [
  { icon: "scan" as const, title: "Deteksi visual cepat", sub: "kandidat produk berbantu AI" },
  { icon: "lock" as const, title: "Klaim berlaku 24 jam", sub: "QR setoran 30 menit" },
  { icon: "pin" as const, title: "Titik pengumpulan mitra", sub: "direktori demo · lokasi nyata menyusul" },
];

const STEP_SPECS = [
  {
    no: "01",
    title: "Pindai kemasan kosmetik secara presisi.",
    body: "Unggah foto kemasan dari kamera perangkat Anda. Layanan pengenalan visual menghasilkan kandidat SKU dari katalog aktif; bila keyakinan rendah atau tidak dikenal, klaim masuk antrean review manual. Tidak ada poin sebelum verifikasi fisik.",
    art: <ScanArt />,
    specs: [
      { hint: "Hasil", value: "Kandidat produk" },
      { hint: "Material", value: "dari katalog" },
      { hint: "Bila ragu", value: "Review manual" },
    ],
    foot: "Foto tersimpan privat · hash tercatat",
  },
  {
    no: "02",
    title: "Konfirmasi klaim & tunjukkan QR ke petugas.",
    body: "Setelah kandidat disetujui, konfirmasi untuk mengunci tarif demo. Sistem menerbitkan QR berbatas waktu 30 menit yang bisa diterbitkan ulang selama klaim berlaku 24 jam; token lama otomatis dicabut.",
    art: <QrArt />,
    specs: [
      { hint: "QR setoran", value: "TTL 30 menit" },
      { hint: "Masa klaim", value: "24 jam" },
      { hint: "Terbit ulang", value: "token lama dicabut" },
    ],
    foot: "Token mentah hanya tampil sekali",
  },
  {
    no: "03",
    title: "Verifikasi bobot & ceklis fisik mitra.",
    body: "Petugas mitra memindai QR, memeriksa kondisi kemasan lewat ceklis wajib, dan menimbang gram aktual. Poin dihitung dari tarif terkunci, bukan dari berat; lima entri ledger dan komitmen anggaran dicatat atomik dalam satu transaksi.",
    art: <div className="grid min-h-52 place-items-center rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6"><GaugeArt percent={94} /></div>,
    specs: [
      { hint: "Contoh botol", value: "42 g" },
      { hint: "Poin demo", value: "40 poin" },
      { hint: "Alokasi", value: "Rp1.000 (simulasi)" },
    ],
    foot: "Penolakan fisik tidak memberi poin",
  },
  {
    no: "04",
    title: "Klaim final & alokasi insentif (simulasi).",
    body: "Setelah penerimaan fisik, status menjadi COLLECTED dengan poin final. Alokasi demo tercatat di ledger append-only: konsumen, mitra, pengolah, dan platform. Tidak ada pencairan tunai, e-wallet, atau emas di tahap ini.",
    art: <div className="grid min-h-52 place-items-center rounded-[var(--radius-card)] bg-[linear-gradient(160deg,#0b3527,#02150d)] p-6"><PhoneArt /></div>,
    specs: [
      { hint: "Status akhir", value: "COLLECTED" },
      { hint: "Poin", value: "final & tidak berubah" },
      { hint: "Pencairan", value: "tidak tersedia (demo)" },
    ],
    foot: "Riwayat poin dapat diunduh dari akun",
  },
];

const FAQS = [
  {
    q: "Apakah botol kosmetik harus dicuci sebelum disetorkan?",
    a: "Cucu kilas satu gelombang: kemasan sebaiknya kosong dan kering agar penimbangan akurat. Ceklis fisik mitra menilai kondisi; kemasan dengan residu minyak tetap dapat disetorkan dan dinilai oleh petugas, namun tidak dijanjikan hasil tertentu.",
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

export default function CaraKerjaPage() {
  return <PublicShell>
    <section className="hero-deep">
      <div className="ui-stack mx-auto w-full max-w-6xl items-center px-5 py-14 text-center lg:py-20">
        <Badge tone="demo">Alur sirkular Cireva</Badge>
        <h1 className="h-display max-w-3xl text-[var(--color-on-dark)]">Empat langkah cerdas mengubah kemasan menjadi <span className="gold-text">aset tercatat</span>.</h1>
        <p className="max-w-2xl text-[var(--color-muted-on-dark)]">Mengubah kemasan kosmetik bekas menjadi nilai sirkular dengan proses berjenjang: kandidat AI, konfirmasi pengguna, QR berbatas waktu, dan verifikasi fisik mitra.</p>
        <div className="flex flex-wrap justify-center gap-2">
          {HERO_CHIPS.map((chip) => <span key={chip.title} className="ui-chip on-dark !border-[var(--color-line-dark)] !bg-[var(--color-glass)] !text-[var(--color-on-dark)]"><Chip icon={<Icon name={chip.icon} size={14} />}>{chip.title}</Chip><span className="text-[.6875rem] text-[var(--color-muted-on-dark)]">{chip.sub}</span></span>)}
        </div>
      </div>
    </section>

    <section className="py-16">
      <ol className="ui-stack mx-auto w-full max-w-5xl px-5">
        {STEP_SPECS.map((step) => <li key={step.no} className="ui-card grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-center">
          <div className="grid gap-4">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-[var(--radius-control)] bg-[var(--color-brand)] font-heading text-lg font-bold text-white">{step.no}</span>
              <Badge tone="neutral">Langkah {step.no}</Badge>
            </div>
            <h2 className="text-xl">{step.title}</h2>
            <p className="ui-muted text-sm">{step.body}</p>
            <dl className="grid gap-3 sm:grid-cols-3">
              {step.specs.map((spec) => <div key={spec.hint} className="rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] p-3">
                <dt className="ui-field-hint tracking-wide uppercase">{spec.hint}</dt>
                <dd className="font-heading text-sm font-bold">{spec.value}</dd>
              </div>)}
            </dl>
            <p className="ui-field-hint flex items-center gap-2"><Icon name="check" size={14} className="text-[var(--color-brand)]" /> {step.foot}</p>
          </div>
          {step.art}
        </li>)}
      </ol>
    </section>

    <section className="panel-mint py-16">
      <div className="ui-stack mx-auto w-full max-w-6xl px-5">
        <SectionHead eyebrow="Simulasi kalkulator sirkular" title={<>Hitung potensi <span className="green-text">kemasan terkumpul</span> Anda</>} sub="Estimasi gram dan poin memakai tarif demo 40 poin per botol 42 g. Bobot aktual selalu ditetapkan mitra." />
        <div className="ui-card grid items-center justify-between gap-6 md:grid-cols-[1fr_auto]">
          <div className="grid gap-2">
            <p className="ui-field-hint tracking-wide uppercase">Contoh cepat</p>
            <p className="text-2xl font-bold tabular-nums">15 botol × 42 g ≈ 630 g → <span className="text-[var(--color-brand)]">600 poin</span> <Badge tone="demo">estimasi</Badge></p>
            <p className="ui-muted text-sm">Alokasi simulasi Rp15.000 (400 konsumen + 300 mitra + 200 pengolah + 100 platform per 40 poin).</p>
          </div>
          <CTAButton href="/kalkulator" variant="primary">Buka Kalkulator Dampak <Icon name="arrow" size={16} /></CTAButton>
        </div>
      </div>
    </section>

    <section className="py-16">
      <div className="ui-stack mx-auto w-full max-w-6xl px-5">
        <SectionHead eyebrow="Regulasi & logistik" title="Dukungan kepatuhan yang jujur." sub="Mengacu arah kebijakan pengolahan kemasan; Cireva menyediakan catatan data, bukan sertifikasi resmi." />
        <div className="grid gap-5 md:grid-cols-3">
          {[
            { icon: "doc" as const, title: "API & pelaporan data", body: "Data klaim, batch, dan ledger tersedia via API terautentikasi untuk lampiran laporan internal brand.", foot: "Integrasi API →" },
            { icon: "box" as const, title: "Logistik batch terstruktur", body: "Mitra menutup batch penerimaan; pengolah mencatat hasil pemulihan gram dengan selisih yang diungkap jujur.", foot: "Lihat alur batch →" },
            { icon: "shield" as const, title: "Catatan verifikasi internal", body: "Setiap penerimaan menyimpan aktor, tarif, dan audit demo. Tidak ada klaim ISO, LCA, atau lembaga pihak ketiga.", foot: "Baca batasan →" },
          ].map((card) => <article key={card.title} className="ui-card grid gap-3">
            <span className="leaf-mark" aria-hidden="true"><Icon name={card.icon} size={20} /></span>
            <h3 className="text-lg">{card.title}</h3>
            <p className="ui-muted text-sm">{card.body}</p>
            <p className="ui-field-hint mt-auto">{card.foot}</p>
          </article>)}
        </div>
      </div>
    </section>

    <section className="panel-mint py-16">
      <div className="ui-stack mx-auto w-full max-w-4xl px-5">
        <SectionHead eyebrow="Pertanyaan Anda terjawab" title="Pertanyaan Umum (FAQ)" sub="Seputar alur klaim, penolakan fisik, dan batasan demo." />
        <div className="ui-stack !gap-3">
          {FAQS.map((faq, index) => <FaqItem key={faq.q} question={faq.q} open={index === 0}>{faq.a}</FaqItem>)}
        </div>
      </div>
    </section>

    <section className="pb-16">
      <div className="hero-deep mx-auto grid w-full max-w-6xl gap-8 rounded-[var(--radius-card)] p-6 sm:p-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
        <div className="grid gap-4">
          <Badge tone="demo">Teknologi green AI & riset</Badge>
          <h2 className="h-section text-[var(--color-on-dark)]">Lindungi bumi, raih catatan sirkular hari ini.</h2>
          <p className="text-[var(--color-muted-on-dark)]">Cireva membuka dua jalur demo: konsumen memulai dari pindaian pertama, sedangkan brand meninjau antarmuka laporan B2B yang sepenuhnya berlabel simulasi.</p>
          <div className="flex flex-wrap gap-3">
            <CTAButton href="/register">Buka Pemindai Demo <Icon name="arrow" size={16} /></CTAButton>
            <Link href="/bisnis" className="ui-button ui-button-ghost text-[var(--color-on-dark)]">Konsultasi Perusahaan B2B</Link>
          </div>
          <p className="ui-field-hint">Tanpa unduhan · tanpa biaya · insentif simulasi.</p>
        </div>
        <div className="grid gap-4">
          <PhoneArt />
          <div className="stat-glass grid gap-2 text-center">
            <p className="text-[.6875rem] font-bold tracking-[.12em] text-[var(--color-muted-on-dark)] uppercase">Pindai untuk mulai (demo)</p>
            <p className="text-sm font-bold text-[var(--color-on-dark)]">+40 poin per botol 42 g · tarif demo</p>
          </div>
        </div>
      </div>
    </section>
  </PublicShell>;
}

export const instant = false;
