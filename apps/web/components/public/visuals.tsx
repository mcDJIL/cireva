import Image from "next/image";
import { Icon } from "./icon";

/** Clean illustration assets (no legacy brand marks) used across public pages. */
export function ScanPhoto({ className = "" }: { className?: string }) {
  return (
    <figure className={`relative overflow-hidden rounded-2xl bg-[#06231a] ${className}`}>
      <Image
        src="/images/design/fitur-scan.png"
        alt="Ilustrasi pemindai genggam mengarah ke botol serum amber di latar hijau"
        width={527}
        height={225}
        loading="eager"
        sizes="(max-width: 768px) 100vw, 520px"
        className="h-full w-full object-cover transition-transform duration-700 ease-out hover:scale-105"
      />
      <figcaption className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-[#85f8c4]/25 bg-[#04160e]/75 px-3 py-1 text-[10px] font-semibold text-[#a7f3d0] backdrop-blur-md">
        <span className="size-1.5 rounded-full bg-[#85f8c4] animate-pulse-soft" aria-hidden="true" />
        Ilustrasi · AI menyarankan kandidat
      </figcaption>
    </figure>
  );
}

export function BottlePhoto({ className = "" }: { className?: string }) {
  return (
    <div className={`relative grid place-items-center overflow-hidden rounded-2xl bg-[linear-gradient(145deg,#eefbf5,#ffffff)] ${className}`}>
      <Image
        src="/images/design/bento-1.png"
        alt="Ilustrasi botol serum dengan pemindai visual hijau"
        width={240}
        height={240}
        loading="eager"
        sizes="240px"
        className="h-auto w-full max-w-[220px] object-contain drop-shadow-[0_16px_30px_rgba(0,105,72,0.18)] transition-transform duration-700 ease-out hover:scale-105"
      />
    </div>
  );
}

export function QrPhoto({ className = "" }: { className?: string }) {
  return (
    <div className={`relative grid place-items-center overflow-hidden rounded-2xl border border-emerald-950/10 bg-[linear-gradient(160deg,#06231a,#04160e)] p-4 ${className}`}>
      <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-gradient-to-r from-transparent via-[#85f8c4] to-transparent opacity-70 animate-pulse-soft" aria-hidden="true" />
      <Image
        src="/images/design/step-qr.png"
        alt="Ilustrasi kode QR untuk ditunjukkan ke petugas mitra"
        width={128}
        height={128}
        loading="eager"
        sizes="128px"
        className="h-28 w-28 rounded-2xl object-cover sm:h-32 sm:w-32"
      />
      <span className="mt-2 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#a7f3d0]">
        QR setoran · TTL 30 menit
      </span>
    </div>
  );
}

/** CSS phone mockup with Cireva branding — no legacy assets. */
export function PhoneMockup({ className = "" }: { className?: string }) {
  return (
    <div className={`relative mx-auto w-full max-w-[260px] ${className}`} aria-hidden="true">
      <div className="animate-float rounded-[2.4rem] border-[6px] border-[#0a1f16] bg-[linear-gradient(160deg,#006948,#003826)] p-2 shadow-[0_30px_70px_-18px_rgba(2,21,13,0.75)]">
        <div className="relative overflow-hidden rounded-[1.9rem] bg-[linear-gradient(165deg,#0b3527,#02150d)] p-3 text-[#e6fff1]">
          <div className="mx-auto mb-2 h-1 w-12 rounded-full bg-black/40" />
          <div className="flex items-center justify-between text-[9px] text-[#95d3ba]">
            <span className="font-heading font-bold text-[#f5fff7]">Cireva.</span>
            <span className="rounded-full bg-[#fbbf24]/20 px-1.5 py-0.5 text-[8px] font-bold text-[#fbbf24]">DEMO</span>
          </div>
          <div className="relative mt-2 grid h-40 place-items-center overflow-hidden rounded-2xl border border-[#10b981]/30 bg-[#10b981]/10">
            <span className="absolute inset-x-4 top-0 h-px bg-[#85f8c4] shadow-[0_0_12px_#85f8c4] animate-scan-line" />
            <div className="relative grid size-24 place-items-center rounded-2xl border-2 border-dashed border-[#85f8c4]/50">
              <Icon name="scan" size={34} className="text-[#85f8c4]" />
            </div>
            <span className="absolute bottom-2 left-2 rounded-full bg-black/50 px-2 py-0.5 text-[8px] text-[#a7f3d0]">
              Kandidat produk · review manual
            </span>
          </div>
          <div className="mt-3 grid gap-1.5">
            <div className="flex items-center justify-between rounded-xl bg-white/5 px-2.5 py-2 text-[9px]">
              <span className="text-[#95d3ba]">Estimasi poin</span>
              <span className="font-heading font-bold text-[#fbbf24]">+40 poin</span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-white/5 px-2.5 py-2 text-[9px]">
              <span className="text-[#95d3ba]">Status</span>
              <span className="font-semibold text-[#85f8c4]">Menunggu fisik</span>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-[9px] font-bold">
            <span className="rounded-full bg-[#10b981]/30 py-1.5 text-center text-[#e6fff1]">Pindai</span>
            <span className="rounded-full border border-[#10b981]/40 py-1.5 text-center text-[#a7f3d0]">Ulangi</span>
          </div>
        </div>
      </div>
      <div className="absolute -left-5 top-8 hidden rounded-2xl border border-white/15 bg-[#04160e]/75 px-3 py-2 text-[10px] text-[#a7f3d0] shadow-xl backdrop-blur-md sm:block animate-float-soft">
        <span className="block font-heading text-[11px] font-bold text-white">40 poin / 42 g</span>
        tarif demo v1
      </div>
      <div className="absolute -right-4 bottom-12 hidden rounded-2xl border border-white/15 bg-[#04160e]/75 px-3 py-2 text-[10px] text-[#a7f3d0] shadow-xl backdrop-blur-md sm:block animate-float-soft delay-300">
        <span className="block font-heading text-[11px] font-bold text-white">QR 30 menit</span>
        klaim 24 jam
      </div>
    </div>
  );
}

/** Dark portal preview used on Beranda and Bisnis. Numbers are explicitly simulation. */
export function PortalMockup({ compact = false }: { compact?: boolean }) {
  const bars = [42, 55, 48, 66, 58, 78, 72, 90];
  return (
    <div className="relative overflow-hidden rounded-3xl border border-emerald-400/20 bg-[linear-gradient(160deg,#06231a_0%,#03150e_60%,#04160e_100%)] p-4 text-[#f5fff7] shadow-[0_30px_60px_-25px_rgba(2,18,12,0.75)] sm:p-5">
      <div className="relative flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-lg bg-[#10b981]/20 text-[#85f8c4]"><Icon name="chart" size={15} /></span>
          <div>
            <p className="font-heading text-xs font-bold sm:text-sm">Portal Brand · Cireva</p>
            <p className="text-[9px] text-[#95d3ba]">Pratinjau antarmuka · data simulasi</p>
          </div>
        </div>
        <span className="rounded-full border border-[#fbbf24]/30 bg-[#fbbf24]/10 px-2 py-0.5 text-[9px] font-bold text-[#fbbf24]">SIMULASI</span>
      </div>

      <dl className={`relative mt-4 grid gap-2 ${compact ? "grid-cols-3" : "grid-cols-3"}`}>
        {[
          { label: "Klaim diterima", value: "1.248" },
          { label: "Gram terkumpul", value: "52,4 kg" },
          { label: "Batch dipulihkan", value: "18" },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-emerald-400/15 bg-white/5 p-2.5">
            <dt className="text-[9px] leading-tight text-[#95d3ba]">{item.label}</dt>
            <dd className="mt-1 font-heading text-sm font-extrabold tabular-nums sm:text-lg">{item.value}</dd>
          </div>
        ))}
      </dl>

      <div className="relative mt-4 rounded-2xl border border-emerald-400/15 bg-black/20 p-3">
        <div className="flex items-center justify-between text-[10px] text-[#95d3ba]">
          <span>Aliran klaim terverifikasi</span>
          <span className="font-semibold text-[#85f8c4]">+34,8% ilustrasi</span>
        </div>
        <div className="mt-3 flex h-20 items-end gap-1.5 sm:h-24" aria-hidden="true">
          {bars.map((height, index) => (
            <span
              key={index}
              className={`bar-anim flex-1 rounded-t-md ${index === bars.length - 1 ? "bg-gradient-to-t from-[#fbbf24] to-[#fcd34d]" : "bg-gradient-to-t from-[#006948] to-[#34d399]"}`}
              style={{ height: `${height}%`, animationDelay: `${index * 70}ms` }}
            />
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[8px] text-[#95d3ba]">
          <span>Jan</span><span>Feb</span><span>Mar</span><span>Apr</span><span>Mei</span><span>Jun</span>
        </div>
      </div>

      {!compact ? (
        <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#95d3ba]">
          <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-[#85f8c4]" /> Batch #9482 terverifikasi</span>
          <span>14 dtk lalu · ilustrasi</span>
        </div>
      ) : null}
    </div>
  );
}
