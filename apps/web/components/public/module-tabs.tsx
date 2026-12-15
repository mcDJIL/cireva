"use client";

import { useState } from "react";
import { Icon } from "@/components/public/icon";
import { QrPhoto, ScanPhoto } from "@/components/public/visuals";

type ModuleKey = "ai" | "finance" | "logistics" | "esg" | "calculator";

const MODULES: Array<{
  key: ModuleKey;
  label: string;
  badge: string;
  icon: "scan" | "coins" | "box" | "doc" | "chart";
  title: string;
  body: string;
  rows: Array<[string, string]>;
  foot: string;
  tone: "mint" | "amber" | "white" | "dark";
  visual?: "scan" | "qr" | "coins" | "bars" | "gauge";
}> = [
  {
    key: "ai",
    label: "Sensor & AI",
    badge: "Modul 01 · Pengenalan visual",
    icon: "scan",
    title: "Kandidat produk dari katalog aktif",
    body: "AI visual menyarankan SKU berdasarkan bentuk dan warna kemasan. Sistem tidak mengklaim spektroskopi atau akurasi persentase; kandidat diverifikasi manusia.",
    rows: [
      ["Keluaran", "Kandidat SKU"],
      ["Tidak pasti", "Review manual"],
      ["Material", "Katalog + ceklis mitra"],
    ],
    foot: "Foto kemasan tersimpan privat",
    tone: "mint",
    visual: "scan",
  },
  {
    key: "finance",
    label: "Finansial Sirkular",
    badge: "Modul 02 · Alokasi insentif",
    icon: "coins",
    title: "Tarif terkunci & alokasi demo",
    body: "Konfirmasi mengunci tarif versi aktif. Penerimaan fisik mencatat tepat lima entri: poin konsumen, fee mitra, cadangan pengolah, platform, dan total.",
    rows: [
      ["Tarif demo", "40 poin / 42 g"],
      ["Alokasi", "Rp1.000 (simulasi)"],
      ["Anggaran", "Terkunci atomik"],
    ],
    foot: "Tanpa pencairan tunai",
    tone: "amber",
    visual: "coins",
  },
  {
    key: "logistics",
    label: "Logistik & Titik Mitra",
    badge: "Modul 03 · Titik & batch",
    icon: "box",
    title: "Direktori mitra & batch penerimaan",
    body: "Titik pengumpulan ditampilkan dari data demo. Mitra menutup batch penerimaan; pengolah mencatat hasil pemulihan gram tanpa klaim per-botol.",
    rows: [
      ["Direktori", "Data demo"],
      ["Batch", "1 brand + material"],
      ["Pemulihan", "Per batch (gram)"],
    ],
    foot: "Selisih batch diungkap, bukan disembunyikan",
    tone: "white",
    visual: "qr",
  },
  {
    key: "esg",
    label: "Kepatuhan EPR",
    badge: "Modul 04 · Data EPR",
    icon: "doc",
    title: "Catatan pendukung laporan EPR",
    body: "Riwayat verifikasi, ledger, dan audit aktor siap diekspor sebagai data pendukung laporan internal. Bukan sertifikasi resmi atau klaim kepatuhan.",
    rows: [
      ["Audit", "Aktor & operasi"],
      ["Ledger", "Append-only"],
      ["Klaim", "Tanpa sertifikasi"],
    ],
    foot: "Metodologi karbon belum tervalidasi",
    tone: "dark",
    visual: "bars",
  },
  {
    key: "calculator",
    label: "Edukasi & Kalkulator",
    badge: "Modul 05 · Simulasi dampak",
    icon: "chart",
    title: "Hitung estimasi gram, poin & alokasi demo",
    body: "Kalkulator berjalan lokal di peramban memakai tarif demo v1. Tidak ada klaim karbon atau air; hasil hanya estimasi edukasi yang menunggu verifikasi fisik mitra.",
    rows: [
      ["Input", "Botol & material"],
      ["Perhitungan", "Lokal di peramban"],
      ["Klaim karbon", "Tidak dihitung"],
    ],
    foot: "Estimasi, bukan janji insentif",
    tone: "mint",
    visual: "gauge",
  },
];

const FILTERS: Array<{ key: "all" | ModuleKey; label: string }> = [
  { key: "all", label: "Semua Modul (5)" },
  ...MODULES.map((item) => ({ key: item.key, label: item.label })),
];

const TONES = {
  mint: "border-emerald-950/8 bg-[linear-gradient(150deg,#ffffff_0%,#effaf4_100%)]",
  amber: "border-amber-500/15 bg-[linear-gradient(150deg,#fffaf0_0%,#fff4df_100%)]",
  white: "border-emerald-950/8 bg-white",
  dark: "border-emerald-400/20 bg-[linear-gradient(155deg,#06231a_0%,#03150e_100%)] text-[#f5fff7]",
} as const;

function ModuleVisual({ kind }: { kind?: string }) {
  if (kind === "scan") {
    return (
      <div className="grid gap-2">
        <ScanPhoto className="min-h-40" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {["Kaca flint", "PET #1", "Tutup logam", "HDPE #2"].map((material, index) => (
            <div key={material} className="rounded-xl border border-emerald-950/8 bg-white/80 p-2.5">
              <p className="text-[8px] font-bold tracking-wide text-slate-400 uppercase">Material 0{index + 1}</p>
              <p className="font-heading text-[11px] font-bold text-inkdark">{material}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (kind === "qr") {
    return (
      <div className="grid gap-2 sm:grid-cols-[auto_1fr] sm:items-center">
        <QrPhoto />
        <div className="grid gap-2">
          {["Batch 1 brand + material", "Gram aktual dicatat", "Selisih diungkap"].map((row) => (
            <span key={row} className="flex items-center gap-2 rounded-xl border border-emerald-950/8 bg-[#f7faf9] px-3 py-2 text-xs font-semibold text-slate-600">
              <Icon name="check" size={14} className="flex-none text-brand" /> {row}
            </span>
          ))}
        </div>
      </div>
    );
  }
  if (kind === "coins") {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-amber-500/20 bg-[linear-gradient(145deg,#fff7e6,#ffe9b8)] p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold tracking-[0.1em] text-[#92400e] uppercase">Tarif demo v1</span>
          <span className="rounded-full bg-white/70 px-2 py-0.5 text-[9px] font-bold text-[#92400e]">SIMULASI</span>
        </div>
        <p className="mt-2 font-heading text-3xl font-extrabold text-[#3b2a05] tabular-nums">40 poin</p>
        <p className="text-xs text-[#7c5a16]">per botol 42 g · alokasi Rp1.000</p>
        <div className="mt-3 grid grid-cols-2 gap-2 text-[10px] font-semibold text-[#7c5a16]">
          <span className="rounded-xl bg-white/65 px-2.5 py-1.5">Konsumen Rp400</span>
          <span className="rounded-xl bg-white/65 px-2.5 py-1.5">Mitra Rp300</span>
          <span className="rounded-xl bg-white/65 px-2.5 py-1.5">Pengolah Rp200</span>
          <span className="rounded-xl bg-white/65 px-2.5 py-1.5">Platform Rp100</span>
        </div>
      </div>
    );
  }
  if (kind === "bars") {
    return (
      <div className="rounded-2xl border border-emerald-400/15 bg-black/20 p-4">
        <div className="flex items-center justify-between text-[10px] text-[#95d3ba]">
          <span>Ilustrasi aliran klaim</span>
          <span className="font-semibold text-[#85f8c4]">data demo</span>
        </div>
        <div className="mt-3 flex h-24 items-end gap-1.5" aria-hidden="true">
          {[38, 55, 47, 70, 62, 92].map((height, index) => (
            <span key={index} className={`bar-anim flex-1 rounded-t-md ${index === 5 ? "bg-gradient-to-t from-[#f59e0b] to-[#fcd34d]" : "bg-gradient-to-t from-[#006948] to-[#34d399]"}`} style={{ height: `${height}%`, animationDelay: `${index * 80}ms` }} />
          ))}
        </div>
      </div>
    );
  }
  if (kind === "gauge") {
    return (
      <div className="grid items-center gap-3 sm:grid-cols-[auto_1fr]">
        <div className="mx-auto grid size-32 place-items-center rounded-full bg-[conic-gradient(#10b981_0_68%,#e2ece6_68%_100%)] p-3" aria-hidden="true">
          <div className="grid size-full place-items-center rounded-full bg-white text-center">
            <div>
              <p className="font-heading text-lg font-extrabold text-inkdark">42 g</p>
              <p className="text-[9px] font-bold text-brand">→ 40 poin</p>
            </div>
          </div>
        </div>
        <div className="grid gap-2 text-xs text-slate-600">
          <span className="flex items-center gap-2 rounded-xl border border-emerald-950/8 bg-[#f7faf9] px-3 py-2"><Icon name="check" size={14} className="flex-none text-brand" /> PET 42 g · Kaca 110 g</span>
          <span className="flex items-center gap-2 rounded-xl border border-emerald-950/8 bg-[#f7faf9] px-3 py-2"><Icon name="check" size={14} className="flex-none text-brand" /> Kondisi rusak × 0,85</span>
          <span className="flex items-center gap-2 rounded-xl border border-emerald-950/8 bg-[#f7faf9] px-3 py-2"><Icon name="check" size={14} className="flex-none text-brand" /> Tanpa klaim karbon/air</span>
        </div>
      </div>
    );
  }
  return null;
}

export function ModuleExplorer() {
  const [active, setActive] = useState<"all" | ModuleKey>("all");
  const visible = active === "all" ? MODULES : MODULES.filter((item) => item.key === active);

  return (
    <div className="grid gap-7">
      <div className="flex flex-wrap justify-center gap-2" role="tablist" aria-label="Filter modul">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={active === item.key}
            onClick={() => setActive(item.key)}
            className={`min-h-10 rounded-full border px-4 font-heading text-xs font-bold transition-all duration-300 ${
              active === item.key
                ? "border-brand bg-brand text-white shadow-[0_10px_24px_-10px_rgba(0,105,72,0.7)]"
                : "border-emerald-950/10 bg-white text-slate-600 hover:-translate-y-0.5 hover:border-brand/30 hover:text-brand"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div key={active} className={`grid gap-5 ${visible.length === 1 ? "mx-auto w-full max-w-3xl" : "md:grid-cols-2"}`}>
        {visible.map((item, index) => (
          <article
            key={item.key}
            className={`${visible.length > 1 && index === visible.length - 1 && visible.length % 2 === 1 ? "md:col-span-2" : ""} animate-fade-up group grid gap-4 rounded-[1.75rem] border p-5 shadow-[0_20px_50px_-28px_rgba(2,18,12,0.25)] transition-all duration-500 hover:-translate-y-1 hover:shadow-[0_26px_60px_-28px_rgba(0,105,72,0.35)] sm:p-6 ${TONES[item.tone]}`}
            style={{ animationDelay: `${index * 80}ms` }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-bold ${item.tone === "dark" ? "bg-white/10 text-[#85f8c4]" : "bg-brand text-white"}`}>
                <Icon name={item.icon} size={12} /> {item.badge}
              </span>
              <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${item.tone === "dark" ? "border border-white/15 bg-white/10 text-[#fbbf24]" : "border border-emerald-950/10 bg-white text-slate-500"}`}>
                {item.key === "ai" ? "Review manual bila ragu" : "Simulasi"}
              </span>
            </div>
            <h2 className={`font-heading text-xl font-extrabold tracking-tight sm:text-2xl ${item.tone === "dark" ? "text-white" : "text-inkdark"}`}>{item.title}</h2>
            <p className={`text-sm leading-relaxed ${item.tone === "dark" ? "text-[#a7f3d0]" : "text-slate-500"}`}>{item.body}</p>
            {item.visual ? <ModuleVisual kind={item.visual} /> : null}
            <dl className="grid gap-2 sm:grid-cols-3">
              {item.rows.map(([hint, value]) => (
                <div key={hint} className={`min-w-0 rounded-2xl p-3 ${item.tone === "dark" ? "border border-white/10 bg-white/5" : "border border-emerald-950/8 bg-white/80"}`}>
                  <dt className={`text-[9px] font-bold tracking-wide uppercase ${item.tone === "dark" ? "text-[#95d3ba]" : "text-slate-400"}`}>{hint}</dt>
                  <dd className={`mt-0.5 font-heading text-xs font-bold ${item.tone === "dark" ? "text-white" : "text-inkdark"}`}>{value}</dd>
                </div>
              ))}
            </dl>
            <p className={`mt-auto flex items-start gap-2 text-[11px] font-semibold ${item.tone === "dark" ? "text-[#a7f3d0]" : "text-slate-500"}`}>
              <Icon name="check" size={14} className={`mt-0.5 flex-none ${item.tone === "dark" ? "text-[#85f8c4]" : "text-brand"}`} /> {item.foot}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}
