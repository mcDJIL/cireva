"use client";
import { useId, useState } from "react";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { DEMO_RATE, estimateImpact } from "@/lib/public/estimate";

const idr = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);

const MATERIALS: Array<{ key: "pet" | "glass"; title: string; sub: string }> = [
  { key: "pet", title: "PET Polimer", sub: "Plastik kosmetik & botol serum" },
  { key: "glass", title: "Kaca (Amber/Flint)", sub: "Ampul, jar krim & pipet kaca" },
];
const CONDITIONS: Array<{ key: "clean" | "damaged"; title: string; badge: string; sub: string }> = [
  { key: "clean", title: "Utuh & Bersih", badge: "100% nilai", sub: "Kering, label menempel atau terlepas" },
  { key: "damaged", title: "Rusak / Retak", badge: "85% nilai", sub: "Pecah sebagian atau sisa residu minyak" },
];

export function ImpactCalculator() {
  const [bottles, setBottles] = useState(120);
  const [material, setMaterial] = useState<"pet" | "glass">("pet");
  const [condition, setCondition] = useState<"clean" | "damaged">("clean");
  const gramsId = useId();
  const { unitGrams, totalGrams, points, rupiah } = estimateImpact({ bottles, material, condition });
  return <div className="grid gap-6 lg:grid-cols-2">
    <section className="ui-card" aria-labelledby="calc-input">
      <div className="mb-6 flex items-center gap-3">
        <span className="leaf-mark" aria-hidden="true"><Icon name="gear" size={20} /></span>
        <div><p className="ui-field-hint font-semibold tracking-wide uppercase">Input volume & spesifikasi</p><h2 id="calc-input" className="text-xl">Parameter unit wadah</h2></div>
        <Badge tone="neutral" >Kalibrasi demo</Badge>
      </div>
      <div className="mb-6 grid gap-2">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div><label htmlFor="bottles" className="ui-field-label">Jumlah botol kosmetik</label><p className="ui-field-hint">Kemasan skincare, lotion, serum, atau toner</p></div>
          <p className="text-2xl font-bold text-[var(--color-brand)] tabular-nums">{bottles} <span className="text-sm font-semibold text-[var(--color-muted)]">botol</span></p>
        </div>
        <input id="bottles" type="range" min={10} max={500} step={10} value={bottles} onChange={(event) => setBottles(Number(event.target.value))} className="w-full" />
        <div className="flex justify-between text-[.6875rem] text-[var(--color-muted)] tabular-nums"><span>10</span><span>130</span><span>250</span><span>375</span><span>500</span></div>
      </div>
      <fieldset className="mb-6 grid gap-3"><legend className="ui-field-label mb-1">Jenis material kemasan</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {MATERIALS.map((item) => <label key={item.key} className={`cursor-pointer rounded-[var(--radius-control)] border p-4 ${material === item.key ? "border-[var(--color-brand)] bg-[var(--color-success-bg)]" : "border-[var(--color-border)] bg-[var(--color-surface-subtle)]"}`}>
            <input type="radio" name="material" value={item.key} checked={material === item.key} onChange={() => setMaterial(item.key)} className="sr-only" />
            <span className="flex items-center justify-between"><strong className="font-heading text-sm">{item.title}</strong>{material === item.key ? <Icon name="check" size={16} className="text-[var(--color-brand)]" /> : null}</span>
            <span className="ui-field-hint">{item.sub}</span>
          </label>)}
        </div>
      </fieldset>
      <fieldset className="grid gap-3"><legend className="ui-field-label mb-1">Kondisi kemasan diterima</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {CONDITIONS.map((item) => <label key={item.key} className={`cursor-pointer rounded-[var(--radius-control)] border p-4 ${condition === item.key ? "border-[var(--color-brand)] bg-[var(--color-success-bg)]" : "border-[var(--color-border)] bg-[var(--color-surface-subtle)]"}`}>
            <input type="radio" name="condition" value={item.key} checked={condition === item.key} onChange={() => setCondition(item.key)} className="sr-only" />
            <span className="flex items-center justify-between gap-2"><strong className="font-heading text-sm">{item.title}</strong><Badge tone="neutral">{item.badge}</Badge></span>
            <span className="ui-field-hint">{item.sub}</span>
          </label>)}
        </div>
      </fieldset>
      <p className="ui-field-hint mt-6 flex items-center gap-2"><Icon name="shield" size={14} /> Estimasi edukasi di peramban · bukan janji insentif. {DEMO_RATE.label}.</p>
    </section>
    <section className="hero-deep grid content-start gap-5 rounded-[var(--radius-card)] p-6" aria-live="polite">
      <Badge tone="demo">Hasil estimasi · hitung ulang otomatis</Badge>
      <div>
        <p className="ui-field-hint tracking-[.12em] uppercase">Estimasi kemasan terkumpul</p>
        <p className="ui-metric-value !my-1 text-[var(--color-on-dark)]">{new Intl.NumberFormat("id-ID").format(totalGrams)} g <span className="text-base font-semibold text-[var(--color-muted-on-dark)]">≈ {new Intl.NumberFormat("id-ID").format(unitGrams)} g/botol</span></p>
        <p className="ui-field-hint">Bobot aktual ditetapkan mitra saat verifikasi fisik.</p>
      </div>
      <div className="tile-dark grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
        <GaugeInline />
        <div>
          <p className="text-sm font-bold text-[var(--color-on-dark)]">Estimasi poin & alokasi demo</p>
          <p className="ui-field-hint">Poin dihitung per botol 42 g penuh; sisa gram menunggu botol berikutnya. Alokasi contoh: 40 poin = Rp1.000 (400 konsumen + 300 mitra + 200 pengolah + 100 platform).</p>
        </div>
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        <div className="tile-dark"><dt className="ui-field-hint tracking-wide uppercase">Poin (estimasi)</dt><dd className="text-xl font-bold text-[var(--color-on-dark)] tabular-nums">{new Intl.NumberFormat("id-ID").format(points)}</dd><dd className="ui-field-hint">poin final setelah terima fisik</dd></div>
        <div className="tile-dark"><dt className="ui-field-hint tracking-wide uppercase">Alokasi demo</dt><dd className="text-xl font-bold text-[var(--color-accent)] tabular-nums">{idr(rupiah)}</dd><dd className="ui-field-hint">simulasi · bukan pembayaran</dd></div>
        <div className="tile-dark"><dt className="ui-field-hint tracking-wide uppercase">Status</dt><dd className="text-xl font-bold text-[var(--color-on-dark)]">Demo</dd><dd className="ui-field-hint">data nyata muncul di riwayat</dd></div>
      </dl>
      <a href="/register" className="ui-button ui-button-secondary w-full">Coba alur demo →</a>
      <p id={gramsId} className="ui-field-hint">Perhitungan murni matematis tanpa mengirim data.</p>
    </section>
  </div>;
}

function GaugeInline() {
  return <div className="donut !h-24 !w-24" aria-hidden="true"><span className="text-center text-[var(--color-on-dark)]"><strong className="block text-base">40 g</strong><span className="text-[.5625rem] uppercase">per poin</span></span></div>;
}
