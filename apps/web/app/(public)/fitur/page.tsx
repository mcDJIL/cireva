import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/card";
import { CTAButton, SectionHead } from "@/components/public/section";
import { ModuleExplorer } from "@/components/public/module-tabs";
import { PublicShell } from "@/components/shell/public-shell";

export const metadata: Metadata = {
  title: "Fitur Bento · Cireva",
};

const BENCHMARK = [
  { parameter: "Akurasi pemilahan bahan", tradisional: "Manual, rawan salah pilah", cireva: "Kandidat AI + katalog; bahan dipastikan lewat ceklis mitra" },
  { parameter: "Waktu validasi kemasan", tradisional: "Antrean review manual bila ragu", cireva: "Kandidat detik-detik pertama; final setelah verifikasi fisik" },
  { parameter: "Insentif ekonomi", tradisional: "Sering lepas dari nilai nyata", cireva: "Tarif demo terkunci saat konfirmasi (40 poin/42 g)" },
  { parameter: "Jejak data EPR", tradisional: "Catatan tersebar tanpa audit", cireva: "Ledger append-only + audit aktor (demo)" },
  { parameter: "Sisa formula kosmetik", tradisional: "Sering ditolak tanpa alasan", cireva: "Dinilai mitra via ceklis fisik; hasil diungkap jujur" },
] as const;

export default function FiturPage() {
  return <PublicShell>
    <section className="hero-deep">
      <div className="ui-stack mx-auto w-full max-w-6xl items-center px-5 py-14 text-center lg:py-20">
        <Badge tone="demo">Arsitektur modular sirkular</Badge>
        <h1 className="h-display max-w-3xl text-[var(--color-on-dark)]">Eksplorasi Matriks Bento. <span className="green-text">Teknologi di balik setiap tetes & botol.</span></h1>
        <p className="max-w-2xl text-[var(--color-muted-on-dark)]">Dari pengenalan visual berbantu AI hingga pembagian alokasi yang jujur — inilah modul yang menjalankan ekonomi sirkular kemasan kosmetik, lengkap dengan batasannya.</p>
      </div>
    </section>

    <section className="panel-mint py-16">
      <div className="mx-auto w-full max-w-6xl px-5">
        <ModuleExplorer />
      </div>
    </section>

    <section className="py-16">
      <div className="ui-stack mx-auto w-full max-w-6xl px-5">
        <SectionHead align="start" eyebrow="Benchmark & efisiensi" title="Mengapa pendekatan Cireva berbeda dari daur ulang konvensional?" sub="Perbandingan kualitatif; tidak ada statistik pihak ketiga yang dipakai tanpa sumber." />
        <div className="ui-table-region">
          <table className="ui-table">
            <caption>Perbandingan proses (ilustrasi demo)</caption>
            <thead><tr><th scope="col">Parameter sirkular</th><th scope="col">Konvensional</th><th scope="col">Pendekatan Cireva</th></tr></thead>
            <tbody>
              {BENCHMARK.map((row) => <tr key={row.parameter}>
                <th scope="row" className="font-heading">{row.parameter}</th>
                <td className="text-[var(--color-muted)]">{row.tradisional}</td>
                <td className="font-semibold text-[var(--color-brand)]">{row.cireva}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section className="pb-16">
      <div className="hero-deep mx-auto grid w-full max-w-6xl gap-8 rounded-[var(--radius-card)] p-6 sm:p-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
        <div className="grid gap-4">
          <Badge tone="demo">Revolusi ekonomi sirkular kosmetik</Badge>
          <h2 className="h-section text-[var(--color-on-dark)]">Siap mencoba pemindai Cireva secara langsung?</h2>
          <p className="text-[var(--color-muted-on-dark)]">Coba alur demo konsumen sekarang, atau tinjau sisi B2B untuk memahami catatan data yang mengalir ke laporan brand.</p>
          <div className="flex flex-wrap gap-3">
            <CTAButton href="/register">Buka Pemindai Demo</CTAButton>
            <Link href="/bisnis" className="ui-button ui-button-ghost text-[var(--color-on-dark)]">Solusi Korporat (B2B)</Link>
          </div>
          <p className="ui-field-hint">Tanpa unduhan · tanpa biaya admin · label demo di setiap angka.</p>
        </div>
        <div className="mockup-dark grid gap-4 p-6">
          <p className="ui-field-hint text-[var(--color-muted-on-dark)]">Pratinjau modul (simulasi)</p>
          <div className="grid gap-2 rounded-[var(--radius-control)] bg-[#02150d66] p-4">
            <div className="flex items-center justify-between"><span className="text-sm font-bold text-[var(--color-on-dark)]">Botol serum 42 g</span><Badge tone="demo">Demo</Badge></div>
            <p className="text-2xl font-bold text-[var(--color-accent)] tabular-nums">+40 poin</p>
            <p className="ui-field-hint">final setelah verifikasi fisik mitra</p>
          </div>
          <p className="ui-field-hint">Angka ilustrasi · bukan metrik langsung.</p>
        </div>
      </div>
    </section>
  </PublicShell>;
}

export const instant = false;
