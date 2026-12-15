"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Icon } from "@/components/public/icon";
import { DEMO_RATE, estimateImpact } from "@/lib/public/estimate";

const idr = (value: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const num = (value: number) => new Intl.NumberFormat("id-ID").format(value);

const MATERIALS: Array<{ key: "pet" | "glass"; title: string; sub: string; icon: "recycle" | "box" }> = [
  { key: "pet", title: "PET Polimer", sub: "Plastik kosmetik & botol serum", icon: "recycle" },
  { key: "glass", title: "Kaca (Amber/Flint)", sub: "Ampul, jar krim & pipet kaca", icon: "box" },
];
const CONDITIONS: Array<{ key: "clean" | "damaged"; title: string; badge: string; sub: string }> = [
  { key: "clean", title: "Utuh & Bersih", badge: "100% nilai", sub: "Kering, label menempel atau terlepas" },
  { key: "damaged", title: "Rusak / Retak", badge: "85% nilai", sub: "Pecah sebagian atau sisa residu minyak" },
];
const QUICK = [10, 50, 120, 250, 500] as const;

export function ImpactCalculator() {
  const [bottles, setBottles] = useState(120);
  const [material, setMaterial] = useState<"pet" | "glass">("pet");
  const [condition, setCondition] = useState<"clean" | "damaged">("clean");
  const rangeId = useId();
  const { unitGrams, totalGrams, points, rupiah } = estimateImpact({ bottles, material, condition });
  const conditionPct = condition === "clean" ? 100 : 85;
  const allocation = [
    { label: "Konsumen", share: 0.4, color: "bg-[#85f8c4]" },
    { label: "Mitra", share: 0.3, color: "bg-[#34d399]" },
    { label: "Pengolah", share: 0.2, color: "bg-[#fbbf24]" },
    { label: "Platform", share: 0.1, color: "bg-white/60" },
  ];

  return (
    <div className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
      {/* INPUT */}
      <section className="grid gap-6 rounded-[1.75rem] border border-emerald-950/8 bg-white p-5 shadow-[0_24px_60px_-34px_rgba(2,18,12,0.3)] sm:p-7" aria-labelledby="calc-input">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-[linear-gradient(145deg,#00855d,#006948)] text-white shadow-[0_10px_24px_-8px_rgba(0,105,72,0.55)]">
              <Icon name="gear" size={20} />
            </span>
            <div>
              <p className="text-[10px] font-bold tracking-[0.1em] text-brand uppercase">Input volume &amp; spesifikasi</p>
              <h2 id="calc-input" className="font-heading text-xl font-extrabold tracking-tight text-inkdark">Parameter unit wadah</h2>
            </div>
          </div>
          <span className="rounded-full border border-emerald-950/10 bg-[#f7faf9] px-3 py-1 text-[10px] font-bold text-slate-500">Kalibrasi demo</span>
        </div>

        <div className="grid gap-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <label htmlFor={`${rangeId}-range`} className="font-heading text-sm font-bold text-inkdark">Jumlah botol kosmetik</label>
              <p className="text-[11px] text-slate-500">Kemasan skincare, lotion, serum, atau toner</p>
            </div>
            <p className="font-heading text-2xl font-extrabold text-brand tabular-nums">
              {bottles} <span className="text-xs font-semibold text-slate-500">botol</span>
            </p>
          </div>
          <input
            id={`${rangeId}-range`}
            type="range"
            min={10}
            max={500}
            step={10}
            value={bottles}
            onChange={(event) => setBottles(Number(event.target.value))}
            className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[linear-gradient(90deg,#00855d_0%,#00855d_var(--fill),#e2ece6_var(--fill),#e2ece6_100%)] accent-[#006948]"
            style={{ "--fill": `${((bottles - 10) / 490) * 100}%` } as React.CSSProperties}
          />
          <div className="flex justify-between text-[10px] font-semibold text-slate-400 tabular-nums">
            <span>10</span><span>130</span><span>250</span><span>375</span><span>500</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setBottles(value)}
                className={`min-h-9 rounded-full border px-3.5 font-heading text-xs font-bold transition-all duration-200 ${
                  bottles === value
                    ? "border-brand bg-brand text-white shadow-[0_6px_16px_rgba(0,105,72,0.25)]"
                    : "border-emerald-950/10 bg-white text-slate-600 hover:border-brand/30 hover:text-brand"
                }`}
              >
                {value} botol
              </button>
            ))}
          </div>
        </div>

        <fieldset className="grid gap-3">
          <legend className="mb-1 font-heading text-sm font-bold text-inkdark">Jenis material kemasan</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {MATERIALS.map((item) => {
              const active = material === item.key;
              return (
                <label
                  key={item.key}
                  className={`group cursor-pointer rounded-2xl border p-4 transition-all duration-300 ${
                    active
                      ? "border-brand bg-[linear-gradient(145deg,#f0fdf7,#e6f8ef)] shadow-[0_10px_26px_-16px_rgba(0,105,72,0.5)]"
                      : "border-emerald-950/8 bg-[#f7faf9] hover:border-brand/25 hover:bg-white"
                  }`}
                >
                  <input type="radio" name="material" value={item.key} checked={active} onChange={() => setMaterial(item.key)} className="sr-only" />
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-heading text-sm font-bold text-inkdark">
                      <span className={`grid size-8 place-items-center rounded-lg ${active ? "bg-brand text-white" : "bg-white text-brand"}`}>
                        <Icon name={item.icon} size={15} />
                      </span>
                      {item.title}
                    </span>
                    {active ? <Icon name="check" size={16} className="text-brand" /> : null}
                  </span>
                  <span className="mt-2 block text-[11px] text-slate-500">{item.sub}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="grid gap-3">
          <legend className="mb-1 font-heading text-sm font-bold text-inkdark">Kondisi kemasan diterima</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {CONDITIONS.map((item) => {
              const active = condition === item.key;
              return (
                <label
                  key={item.key}
                  className={`group cursor-pointer rounded-2xl border p-4 transition-all duration-300 ${
                    active
                      ? "border-brand bg-[linear-gradient(145deg,#f0fdf7,#e6f8ef)] shadow-[0_10px_26px_-16px_rgba(0,105,72,0.5)]"
                      : "border-emerald-950/8 bg-[#f7faf9] hover:border-brand/25 hover:bg-white"
                  }`}
                >
                  <input type="radio" name="condition" value={item.key} checked={active} onChange={() => setCondition(item.key)} className="sr-only" />
                  <span className="flex items-center justify-between gap-2">
                    <strong className="font-heading text-sm font-bold text-inkdark">{item.title}</strong>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${active ? "bg-brand text-white" : "bg-white text-slate-500"}`}>{item.badge}</span>
                  </span>
                  <span className="mt-2 block text-[11px] text-slate-500">{item.sub}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <p className="flex items-start gap-2 rounded-2xl bg-[#f7faf9] p-3 text-[11px] leading-relaxed text-slate-500">
          <Icon name="shield" size={14} className="mt-0.5 flex-none text-brand" />
          <span>Estimasi edukasi di peramban · bukan janji insentif. {DEMO_RATE.label}.</span>
        </p>
      </section>

      {/* RESULT */}
      <section
        className="relative grid content-start gap-4 overflow-hidden rounded-[1.75rem] bg-[linear-gradient(155deg,#00855d_0%,#006948_42%,#003826_100%)] p-5 text-[#f5fff7] shadow-[0_28px_70px_-32px_rgba(0,105,72,0.8)] sm:p-7"
        aria-live="polite"
      >

        <div className="relative flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold tracking-[0.08em] text-[#a7f3d0] uppercase backdrop-blur-md">
            <span className="size-1.5 rounded-full bg-[#85f8c4] animate-pulse-soft" aria-hidden="true" /> Hasil estimasi real-time
          </span>
          <span className="rounded-full border border-[#fbbf24]/30 bg-[#fbbf24]/10 px-2.5 py-0.5 text-[9px] font-bold text-[#fbbf24]">SIMULASI</span>
        </div>

        <div className="relative">
          <p className="text-[10px] font-bold tracking-[0.12em] text-[#a7f3d0] uppercase">Estimasi berat kemasan terkumpul</p>
          <p className="mt-1 font-heading text-[clamp(2rem,5vw,2.9rem)] leading-none font-extrabold tracking-tight text-white tabular-nums">
            {num(totalGrams)} g
          </p>
          <p className="mt-1.5 text-xs text-emerald-50/75">≈ {num(unitGrams)} g/botol · bobot aktual ditetapkan mitra saat verifikasi fisik.</p>
        </div>

        <div className="relative grid items-center gap-4 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md sm:grid-cols-[auto_1fr]">
          <div
            className="mx-auto grid size-28 place-items-center rounded-full p-2.5"
            style={{ background: `conic-gradient(#fbbf24 0 ${conditionPct}%, rgba(255,255,255,0.16) ${conditionPct}% 100%)` }}
            role="img"
            aria-label={`Faktor kondisi kemasan ${conditionPct} persen`}
          >
            <div className="grid size-full place-items-center rounded-full bg-[#063a28] text-center">
              <div>
                <p className="font-heading text-lg font-extrabold text-white">{conditionPct}%</p>
                <p className="text-[8px] font-bold tracking-wide text-[#a7f3d0] uppercase">faktor kondisi</p>
              </div>
            </div>
          </div>
          <div className="grid gap-1">
            <p className="font-heading text-sm font-bold text-white">Estimasi poin &amp; alokasi demo</p>
            <p className="text-[11px] leading-relaxed text-emerald-50/75">
              Poin dihitung per 42 g penuh; sisa gram menunggu botol berikutnya. Alokasi contoh: 40 poin = Rp1.000 (400 konsumen + 300 mitra + 200 pengolah + 100 platform).
            </p>
            <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
              {allocation.map((item) => (
                <span key={item.label} className={item.color} style={{ width: `${item.share * 100}%` }} />
              ))}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[9px] text-[#a7f3d0]">
              {allocation.map((item) => (
                <span key={item.label} className="flex items-center gap-1">
                  <span className={`size-1.5 rounded-full ${item.color}`} aria-hidden="true" /> {item.label} {Math.round(item.share * 100)}%
                </span>
              ))}
            </div>
          </div>
        </div>

        <dl className="relative grid gap-2 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/15 bg-black/15 p-3">
            <dt className="text-[9px] font-bold tracking-wide text-[#a7f3d0] uppercase">Poin estimasi</dt>
            <dd className="mt-0.5 font-heading text-xl font-extrabold text-white tabular-nums">{num(points)}</dd>
            <dd className="text-[10px] text-emerald-100/65">final setelah terima fisik</dd>
          </div>
          <div className="rounded-2xl border border-white/15 bg-black/15 p-3">
            <dt className="text-[9px] font-bold tracking-wide text-[#a7f3d0] uppercase">Alokasi demo</dt>
            <dd className="mt-0.5 font-heading text-xl font-extrabold text-[#fbbf24] tabular-nums">{idr(rupiah)}</dd>
            <dd className="text-[10px] text-emerald-100/65">simulasi · bukan pembayaran</dd>
          </div>
          <div className="rounded-2xl border border-white/15 bg-black/15 p-3">
            <dt className="text-[9px] font-bold tracking-wide text-[#a7f3d0] uppercase">Status</dt>
            <dd className="mt-0.5 font-heading text-xl font-extrabold text-white">Demo</dd>
            <dd className="text-[10px] text-emerald-100/65">data nyata muncul di riwayat</dd>
          </div>
        </dl>

        <Link href="/register" className="relative inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(100deg,#fbbf24,#f59e0b)] px-5 font-heading text-sm font-extrabold text-[#1a1203] shadow-[0_14px_30px_rgba(0,0,0,0.25)] transition-all duration-300 hover:-translate-y-0.5">
          Klaim &amp; jadwalkan penyetoran <Icon name="arrow" size={16} />
        </Link>
        <p className="relative text-center text-[10px] text-emerald-100/60">Perhitungan murni matematis tanpa mengirim data ke server.</p>
      </section>
    </div>
  );
}
