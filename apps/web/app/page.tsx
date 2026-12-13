import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { BarArt, PhoneArt, ScanArt } from "@/components/public/art";
import { CTAButton, FaqItem, FictionalBrands, SectionHead } from "@/components/public/section";
import { PublicShell } from "@/components/shell/public-shell";

export const metadata: Metadata = {
  title: "Cireva · Circular Economy, Reimagined.",
};

const BENTO_MATERIALS = ["Kaca flint", "PET #1", "Tutup logam", "HDPE #2"] as const;

const STEPS = [
  {
    tag: "Langkah 01",
    title: "Pindai dalam hitungan detik",
    body: "Foto kemasan kosmetik bekas. AI visual menyarankan kandidat produk dan material dari katalog; hasil tidak pasti masuk antrean review manual.",
    foot: "Tanpa biaya pendaftaran",
  },
  {
    tag: "Langkah 02",
    title: "Konfirmasi & setor ke mitra",
    body: "Konfirmasi kandidat yang disetujui untuk mengunci tarif, lalu tunjukkan QR berbatas waktu 30 menit ke petugas titik mitra.",
    foot: "Tarif terkunci saat konfirmasi",
  },
  {
    tag: "Langkah 03",
    title: "Poin final setelah verifikasi fisik",
    body: "Mitra menimbang dan memeriksa fisik. Poin dan alokasi demo dicatat atomik pada penerimaan; pencairan uang nyata tidak tersedia.",
    foot: "Tanpa pencairan tunai (demo)",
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
    a: "Bukan. Seluruh nilai poin dan rupiah pada demo adalah simulasi alokasi ekonomi sirkular untuk menguji sistem, bukan saldo, e-wallet, emas, atau pembayaran apa pun.",
  },
  {
    q: "Di kota mana titik mitra tersedia?",
    a: "Direktori titik pengumpulan mitra masih terbatas pada data demo. Lokasi nyata akan diumumkan saat mitra operasional aktif; tidak ada klaim cakupan kota.",
  },
] as const;

export default function HomePage() {
  return <PublicShell>
    <section className="hero-deep">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-14 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:py-20">
        <div className="grid gap-6">
          <Badge tone="demo"><span className="size-1.5 rounded-full bg-[var(--color-accent)]" /> Demo MVP · ekosistem sirkular berkembang</Badge>
          <h1 className="h-display max-w-xl text-[var(--color-on-dark)]">Ubah botol kosong menjadi <span className="gold-text">poin bernilai</span>.</h1>
          <p className="max-w-lg text-[var(--color-muted-on-dark)]">Pindai botol skincare, botol, atau wadah minuman. AI visual menyarankan kandidat produk, mitra memverifikasi fisik, dan alokasi insentif dicatat transparan sebagai simulasi demo.</p>
          <div className="flex flex-wrap items-center gap-3">
            <CTAButton href="/register">Mulai Pindai Sekarang <Icon name="arrow" size={16} /></CTAButton>
            <Link href="/cara-kerja" className="ui-button ui-button-ghost text-[var(--color-on-dark)]">Lihat cara kerja</Link>
          </div>
          <p className="ui-field-hint">Insentif simulasi · poin final setelah penerimaan fisik · tanpa pencairan nyata.</p>
        </div>
        <div className="relative grid gap-4">
          <PhoneArt />
          <div className="stat-glass absolute -left-2 top-6 hidden sm:block">
            <p className="text-[.6875rem] font-bold tracking-[.12em] text-[var(--color-muted-on-dark)] uppercase">Poin estimasi</p>
            <p className="text-xl font-bold text-[var(--color-accent)] tabular-nums">+40 <span className="text-xs font-semibold">poin/botol</span></p>
          </div>
          <div className="stat-glass absolute -right-2 bottom-16 hidden sm:block">
            <p className="text-[.6875rem] font-bold tracking-[.12em] text-[var(--color-muted-on-dark)] uppercase">Analisis visual AI</p>
            <p className="text-sm font-bold text-[var(--color-on-dark)]">kandidat · review manual bila ragu</p>
          </div>
        </div>
      </div>
    </section>

    <section className="border-y border-[var(--color-border)] bg-[var(--color-surface)] py-8">
      <div className="mx-auto w-full max-w-6xl px-5">
        <FictionalBrands label="Mitra demo (merek fiktif)" names={["Aurelia", "Kirana Botanica", "Sarinah Labs", "Lumira", "Tanami"]} />
      </div>
    </section>

    <section className="panel-mint py-16">
      <div className="ui-stack mx-auto w-full max-w-6xl px-5">
        <SectionHead
          eyebrow="Bento daur ulang pintar"
          title={<>Dirancang untuk <span className="green-text">kepuasan nyata</span> & <span className="gold-text">dampak terukur</span>.</>}
          sub="Umpan baik tak salah prodi? Salah aspirasi — setiap klaim divalidasi berjenjang: kandidat AI, konfirmasi pengguna, verifikasi fisik mitra, lalu catatan ledger."
          demo
        />
        <div className="grid gap-5 lg:grid-cols-2">
          <article className="ui-card grid gap-4 lg:row-span-2">
            <div className="flex items-center justify-between gap-3"><Badge tone="success">Kandidat AI</Badge><Badge tone="neutral">Review manual bila ragu</Badge></div>
            <h3 className="text-xl">Pengenalan visual berbantu AI</h3>
            <p className="ui-muted text-sm">Model mengenali bentuk dan warna kemasan lalu menyarankan SKU dari katalog aktif. Model tidak membuktikan bahan, berat, atau keaslian; mitralah yang menimbang.</p>
            <ScanArt />
            <ul className="grid gap-3 sm:grid-cols-4">
              {BENTO_MATERIALS.map((material, index) => <li key={material} className="rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] p-3">
                <p className="ui-field-hint tracking-wide uppercase">Material {String(index + 1).padStart(2, "0")}</p>
                <p className="font-heading text-sm font-bold">{material}</p>
              </li>)}
            </ul>
          </article>
          <article className="ui-card grid gap-3">
            <div className="flex items-center justify-between gap-3"><Badge tone="warning">Insentif simulasi</Badge></div>
            <h3 className="text-xl">Ubah sampah menjadi mata uang poin</h3>
            <p className="ui-muted text-sm">Tarif demo terkunci saat konfirmasi: 40 poin per botol 42 g dengan alokasi Rp1.000 (400 konsumen · 300 mitra · 200 pengolah · 100 platform).</p>
            <p className="flex flex-wrap items-baseline gap-2"><strong className="text-2xl tabular-nums">1 botol ≈ 40 poin</strong><Link href="/kalkulator" className="ui-link text-sm">Hitung estimasi →</Link></p>
          </article>
          <article className="ui-card grid gap-3">
            <div className="flex items-center justify-between gap-3"><Badge tone="demo">Telemetri demo</Badge></div>
            <h3 className="text-xl">Kemasan terpantau, bukan janji karbon</h3>
            <p className="ui-muted text-sm">Klaim terkumpul dan gram terpulihkan dicatat terpisah; laporan dampak mengikuti data nyata, bukan angka pemasaran.</p>
            <BarArt label="Ilustrasi antarmuka · data demo, bukan metrik langsung" />
          </article>
        </div>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <article className="ui-card grid gap-3">
            <span className="leaf-mark" aria-hidden="true"><Icon name="pin" size={20} /></span>
            <h3 className="text-lg">Titik setor mitra</h3>
            <p className="ui-muted text-sm">Direktori titik pengumpulan mitra ditampilkan dari data demo. Lokasi nyata diumumkan saat operasional aktif.</p>
            <p className="ui-chip w-fit">Direktori mengikuti segera</p>
          </article>
          <article className="ui-card grid gap-3">
            <span className="leaf-mark" aria-hidden="true"><Icon name="scale" size={20} /></span>
            <h3 className="text-lg">Verifikasi fisik tanpa ragu</h3>
            <p className="ui-muted text-sm">Petugas mitra memeriksa kondisi kemasan dan menimbang gram aktual sebelum status COLLECTED tercatat.</p>
            <div className="flex flex-wrap gap-2"><span className="ui-chip">QR petugas</span><span className="ui-chip">Timbangan mitra</span><span className="ui-chip">Ceklis wajib</span></div>
          </article>
          <article className="ui-card grid gap-3">
            <span className="leaf-mark" aria-hidden="true"><Icon name="doc" size={20} /></span>
            <h3 className="text-lg">Catatan pendukung EPR</h3>
            <p className="ui-muted text-sm">Riwayat klaim, batch, dan ledger append-only menyiapkan data pendukung laporan EPR. Bukan sertifikasi resmi.</p>
            <div className="flex flex-wrap gap-2"><span className="ui-chip">Ledger append-only</span><span className="ui-chip">Audit demo</span></div>
          </article>
        </div>
      </div>
    </section>

    <section className="py-16">
      <div className="ui-stack mx-auto w-full max-w-6xl px-5">
        <SectionHead eyebrow="Penyaluran pengguna mulus" title="Tiga langkah dari meja rias ke poin insentif." sub="Alur vertikal demo dari pindaian hingga penerimaan fisik oleh mitra." />
        <ol className="grid gap-5 lg:grid-cols-3">
          {STEPS.map((step, index) => <li key={step.tag} className="relative ui-card grid gap-3">
            {index > 0 ? <span className="step-dashes" aria-hidden="true" /> : null}
            <div className="flex items-center justify-between gap-3">
              <span className="leaf-mark" aria-hidden="true"><Icon name={index === 0 ? "scan" : index === 1 ? "qr" : "coins"} size={20} /></span>
              <Badge tone="neutral">{step.tag}</Badge>
            </div>
            <h3 className="text-lg">{step.title}</h3>
            <p className="ui-muted text-sm">{step.body}</p>
            <p className="ui-field-hint flex items-center gap-2"><Icon name="check" size={14} className="text-[var(--color-brand)]" /> {step.foot}</p>
          </li>)}
        </ol>
      </div>
    </section>

    <section className="panel-mint py-16">
      <div className="ui-stack mx-auto w-full max-w-6xl gap-8 px-5">
        <SectionHead eyebrow="Untuk brand & mitra" title="Dari silus EPR ke eksekusi yang jujur." sub="Kanvas laporan B2B mengikuti data nyata: klaim terverifikasi, batch, dan pemulihan gram — tanpa angka karbon yang belum tervalidasi metodologi." />
        <div className="grid gap-5 lg:grid-cols-2">
          <article className="mockup-dark grid gap-5 p-6">
            <Badge tone="demo">Ilustrasi antarmuka laporan B2B · simulasi</Badge>
            <h3 className="text-xl text-[var(--color-on-dark)]">Tuntaskan siklus Extended Producer Responsibility (EPR)</h3>
            <p className="ui-muted-on-dark ui-field-hint !text-[var(--color-muted-on-dark)]">Angka berikut adalah contoh tampilan, bukan data langsung.</p>
            <dl className="grid grid-cols-3 gap-3">
              <div className="tile-dark"><dt className="ui-field-hint">Klaim diterima</dt><dd className="text-lg font-bold tabular-nums">1.248</dd></div>
              <div className="tile-dark"><dt className="ui-field-hint">Batch ditutup</dt><dd className="text-lg font-bold tabular-nums">32</dd></div>
              <div className="tile-dark"><dt className="ui-field-hint">Skor data</dt><dd className="text-lg font-bold">AAA <span className="ui-field-hint block">simulasi</span></dd></div>
            </dl>
            <BarArt label="Aliran kemasan paska-konsumsi (simulasi)" />
            <div className="flex flex-wrap gap-3">
              <Link href="/bisnis" className="ui-button ui-button-secondary">Akses B2B</Link>
              <Link href="/kalkulator" className="ui-button ui-button-ghost text-[var(--color-on-dark)]">Kalkulator dampak</Link>
            </div>
          </article>
          <article className="hero-deep grid content-center gap-5 rounded-[var(--radius-card)] p-6 text-center sm:p-10">
            <Badge tone="demo">Onboarding demo instan</Badge>
            <h3 className="h-section text-[var(--color-on-dark)]">Siap mengubah meja rias Anda menjadi catatan sirkular?</h3>
            <p className="ui-field-hint">Coba alur demo: pindai kemasan, konfirmasi kandidat, setor ke mitra, dan pantau poin final. Tidak ada unduhan, tanpa pencairan nyata.</p>
            <div className="mx-auto w-full max-w-60"><PhoneArt /></div>
            <div className="flex flex-wrap justify-center gap-3">
              <CTAButton href="/register">Daftar konsumen</CTAButton>
              <Link href="/login" className="ui-button ui-button-ghost text-[var(--color-on-dark)]">Masuk</Link>
            </div>
            <p className="ui-field-hint">Dipandu 4 langkah · label demo jelas · data kemasan privat.</p>
          </article>
        </div>
      </div>
    </section>

    <section className="py-16">
      <div className="grid gap-10 mx-auto w-full max-w-6xl px-5 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="grid content-start gap-4">
          <SectionHead align="start" eyebrow="Tanya & jawab untukmu" title={<>Pertanyaan yang <span className="green-text">sering diajukan</span></>} sub="Segala hal tentang alur klaim, verifikasi fisik, dan batasan demo." />
          <div className="hero-deep grid gap-4 rounded-[var(--radius-card)] p-6">
            <h3 className="text-lg text-[var(--color-on-dark)]">Punya pertanyaan lain?</h3>
            <p className="ui-field-hint">Tim demo siap menjelaskan batasan sistem: mana data nyata, mana simulasi, dan apa yang belum tersedia.</p>
            <Link href="/login" className="ui-button ui-button-secondary w-fit">Hubungi lewat kanal akun</Link>
            <p className="ui-field-hint flex items-center gap-2"><Icon name="shield" size={14} /> Tanpa data bank & KTP · kemasan tetap privat</p>
          </div>
        </div>
        <div className="ui-stack !gap-3">
          {FAQS.map((faq, index) => <FaqItem key={faq.q} question={faq.q} open={index === 0}>{faq.a}</FaqItem>)}
        </div>
      </div>
    </section>
  </PublicShell>;
}

export const instant = false;
