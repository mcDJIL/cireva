"use client";
import { useState } from "react";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { BarArt, ScanArt } from "@/components/public/art";

const MODULES: Array<{ key: string; label: string; badge: string; title: string; body: string; rows: string[][]; foot: string; art?: "scan" | "bars" }> = [
  { key: "ai", label: "Sensor & AI", badge: "Modul 01 · Pengenalan visual", title: "Kandidat produk dari katalog aktif", body: "AI visual menyarankan SKU berdasarkan bentuk dan warna kemasan. Sistem tidak mengklaim spektroskopi atau akurasi persentase; kandidat diverifikasi manusia.", rows: [["Keluaran", "Kandidat SKU"], ["Tidak pasti", "Review manual"], ["Material", "Katalog + ceklis mitra"]], foot: "Foto kemasan tersimpan privat", art: "scan" },
  { key: "finance", label: "Finansial Sirkular", badge: "Modul 02 · Alokasi insentif", title: "Tarif terkunci & alokasi demo", body: "Konfirmasi mengunci tarif versi aktif. Penerimaan fisik mencatat tepat lima entri: poin konsumen, fee mitra, cadangan pengolah, platform, dan total.", rows: [["Tarif demo", "40 poin / 42 g"], ["Alokasi", "Rp1.000 (simulasi)"], ["Anggaran", "Terkunci atomik"]], foot: "Tanpa pencairan tunai" },
  { key: "logistics", label: "Logistik & Titik Mitra", badge: "Modul 03 · Titik & batch", title: "Direktori mitra & batch penerimaan", body: "Titik pengumpulan ditampilkan dari data demo. Mitra menutup batch penerimaan; pengolah mencatat hasil pemulihan gram tanpa klaim per-botol.", rows: [["Direktori", "Data demo"], ["Batch", "1 brand + material"], ["Pemulihan", "Per batch (gram)"]], foot: "Selisih batch diungkap, bukan disembunyikan", art: "bars" },
  { key: "esg", label: "Kepatuhan EPR", badge: "Modul 04 · Data EPR", title: "Catatan pendukung laporan EPR", body: "Riwayat verifikasi, ledger, dan audit aktor siap diekspor sebagai data pendukung laporan internal. Bukan sertifikasi resmi atau klaim kepatuhan.", rows: [["Audit", "Aktor & operasi"], ["Ledger", "Append-only"], ["Klaim", "Tanpa sertifikasi"]], foot: "Metodologi karbon belum tervalidasi" },
] as const;

const FILTERS = [
  { key: "all", label: "Semua Modul (4)" },
  ...MODULES.map((item) => ({ key: item.key, label: item.label })),
] as const;

export function ModuleExplorer() {
  const [active, setActive] = useState<string>("all");
  const visible = active === "all" ? MODULES : MODULES.filter((item) => item.key === active);
  return <div className="grid gap-8">
    <div className="flex flex-wrap justify-center gap-2" role="tablist" aria-label="Filter modul">
      {FILTERS.map((item) => <button key={item.key} type="button" role="tab" aria-selected={active === item.key}
        onClick={() => setActive(item.key)}
        className={`ui-button ${active === item.key ? "ui-button-primary" : "ui-button-secondary"}`}>
        {item.label}
      </button>)}
    </div>
    <div className="grid gap-5 md:grid-cols-2">
      {visible.map((item) => <article key={item.key} className="ui-card grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="ui-badge ui-tone-success"><Icon name={item.key === "finance" ? "coins" : item.key === "logistics" ? "box" : item.key === "esg" ? "doc" : "scan"} size={12} /> {item.badge}</span>
          {item.art === "scan" ? <Badge tone="neutral">Review manual bila ragu</Badge> : <Badge tone="demo">Simulasi</Badge>}
        </div>
        <h2 className="text-xl">{item.title}</h2>
        <p className="ui-muted text-sm">{item.body}</p>
        {item.art === "scan" ? <ScanArt /> : item.art === "bars" ? <BarArt label="Ilustrasi batch (data demo)" /> : null}
        <dl className="grid gap-3 sm:grid-cols-3">
          {item.rows.map(([hint, value]) => <div key={hint} className="rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] p-3">
            <dt className="ui-field-hint tracking-wide uppercase">{hint}</dt>
            <dd className="font-heading text-sm font-bold">{value}</dd>
          </div>)}
        </dl>
        <p className="ui-field-hint mt-auto flex items-center gap-2"><Icon name="check" size={14} className="text-[var(--color-brand)]" /> {item.foot}</p>
      </article>)}
    </div>
  </div>;
}
