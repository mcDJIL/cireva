"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Icon } from "@/components/public/icon";
import { estimateImpact } from "@/lib/public/estimate";

const idr = (value: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const num = (value: number) => new Intl.NumberFormat("id-ID").format(value);

const QUICK = [1, 15, 50, 100] as const;

export function MiniCalculator() {
  const [bottles, setBottles] = useState(15);
  const id = useId();
  const { unitGrams, totalGrams, points, rupiah } = estimateImpact({ bottles, material: "pet", condition: "clean" });

  return (
    <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
      <div className="grid gap-4 rounded-[1.75rem] border border-emerald-950/8 bg-white p-5 shadow-[0_20px_50px_-28px_rgba(2,18,12,0.25)] sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-brand"><Icon name="recycle" size={19} /></span>
            <div>
              <p className="font-heading text-sm font-extrabold text-inkdark">Jumlah botol kosmetik bulanan</p>
              <p className="text-[11px] text-slate-500">Estimasi cepat memakai contoh botol PET 42 g kondisi utuh</p>
            </div>
          </div>
          <span className="rounded-full bg-emerald-50 px-3 py-1 font-heading text-xs font-bold text-brand tabular-nums">
            {bottles} botol
          </span>
        </div>

        <div className="grid gap-2">
          <label htmlFor={`${id}-range`} className="sr-only">Jumlah botol kosmetik bulanan</label>
          <input
            id={`${id}-range`}
            type="range"
            min={1}
            max={100}
            step={1}
            value={bottles}
            onChange={(event) => setBottles(Number(event.target.value))}
            className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[linear-gradient(90deg,#00855d_0%,#00855d_var(--fill),#e2ece6_var(--fill),#e2ece6_100%)] accent-[#006948]"
            style={{ "--fill": `${((bottles - 1) / 99) * 100}%` } as React.CSSProperties}
          />
          <div className="flex justify-between text-[10px] font-semibold text-slate-400 tabular-nums">
            <span>1</span><span>25</span><span>50</span><span>75</span><span>100</span>
          </div>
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

        <dl className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-2xl border border-emerald-950/8 bg-[#f7faf9] p-3">
            <dt className="text-[10px] font-bold tracking-[0.08em] text-slate-400 uppercase">Bahan contoh</dt>
            <dd className="mt-0.5 font-heading text-sm font-bold text-inkdark">PET #1 · {unitGrams} g/botol</dd>
          </div>
          <div className="rounded-2xl border border-emerald-950/8 bg-[#f7faf9] p-3">
            <dt className="text-[10px] font-bold tracking-[0.08em] text-slate-400 uppercase">Siklus penyetoran</dt>
            <dd className="mt-0.5 font-heading text-sm font-bold text-inkdark">Fleksibel · selama klaim 24 jam</dd>
          </div>
        </dl>

        <p className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
          <Icon name="shield" size={13} className="mt-0.5 flex-none text-brand" />
          Estimasi edukasi di peramban · bukan janji insentif. Bobot aktual ditetapkan mitra saat verifikasi fisik.
        </p>
      </div>

      <div className="relative grid content-start gap-3 overflow-hidden rounded-[1.75rem] bg-[linear-gradient(155deg,#00855d_0%,#006948_45%,#003826_100%)] p-5 text-[#f5fff7] shadow-[0_24px_60px_-28px_rgba(0,105,72,0.75)] sm:p-6" aria-live="polite">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-bold tracking-[0.12em] text-[#a7f3d0] uppercase">Estimasi bulanan · demo</p>
          <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[9px] font-bold text-white">SIMULASI</span>
        </div>
        <div>
          <p className="text-xs text-[#a7f3d0]">Estimasi alokasi demo</p>
          <p className="font-heading text-3xl font-extrabold tracking-tight text-[#fbbf24] tabular-nums sm:text-4xl">{idr(rupiah)}</p>
          <p className="mt-1 text-xs text-emerald-50/75">
            Setara <strong className="text-white">{num(points)} poin</strong> · {num(totalGrams)} g terkumpul
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-md">
            <p className="text-[9px] font-bold tracking-wide text-[#a7f3d0] uppercase">Gram estimasi</p>
            <p className="font-heading text-lg font-extrabold tabular-nums">{num(totalGrams)} g</p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-md">
            <p className="text-[9px] font-bold tracking-wide text-[#a7f3d0] uppercase">Poin demo</p>
            <p className="font-heading text-lg font-extrabold tabular-nums">{num(points)}</p>
          </div>
        </div>
        <p className="text-[10px] leading-relaxed text-emerald-100/70">
          Tarif demo v1 · 40 poin per 42 g. Alokasi Rp1.000 per 40 poin adalah simulasi, bukan saldo atau pembayaran.
        </p>
        <Link href="/kalkulator" className="mt-auto inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#85f8c4] px-4 font-heading text-sm font-bold text-[#04160e] transition-all duration-300 hover:-translate-y-0.5 hover:bg-white">
          Buka kalkulator lengkap <Icon name="arrow" size={15} />
        </Link>
      </div>
    </div>
  );
}
