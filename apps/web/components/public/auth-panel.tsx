import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./icon";

export function AuthPanel({
  eyebrow,
  title,
  sub,
  stats,
  children,
}: {
  eyebrow: string;
  title: ReactNode;
  sub: string;
  stats: Array<{ hint: string; value: string; caption: string; badge: string }>;
  children: ReactNode;
}) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="relative flex min-h-dvh w-full items-center justify-center overflow-hidden bg-[radial-gradient(120%_70%_at_50%_0%,rgba(173,237,211,0.35)_0%,#faf8ff_52%,#faf8ff_100%)] px-3 py-6 sm:px-6 sm:py-10"
    >

      <div className="relative mx-auto grid w-full max-w-[1120px] gap-5 lg:grid-cols-12 lg:gap-8">
        <aside className="on-dark relative flex min-h-[320px] flex-col justify-between gap-8 overflow-hidden rounded-[2rem] bg-[#283044] p-5 text-white shadow-[0_25px_50px_-12px_rgba(0,0,0,0.35)] sm:min-h-[420px] sm:p-8 lg:col-span-7 lg:min-h-[740px] lg:rounded-[3rem] lg:p-10">
          <Image
            src="/images/design/auth-login.png"
            alt="Ilustrasi pemindai kemasan dan botol amber di hutan hijau"
            fill
            priority
            sizes="(max-width: 1023px) 100vw, 58vw"
            className="object-cover object-center opacity-90 transition-transform duration-[1.4s] ease-out hover:scale-[1.03]"
          />
          <div className="absolute inset-0 bg-[linear-gradient(0deg,#283044_0%,rgba(40,48,68,0.72)_45%,rgba(40,48,68,0.08)_100%)]" aria-hidden="true" />
          <div className="absolute inset-0 bg-[radial-gradient(120%_120%_at_100%_0%,rgba(0,105,72,0.35)_0%,transparent_55%)]" aria-hidden="true" />

          <div className="relative z-10 grid gap-3 sm:gap-4">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#85f8c4]/25 bg-white/15 px-3 py-1.5 backdrop-blur-md">
              <span className="size-2 rounded-full bg-[#85f8c4] shadow-[0_0_10px_#85f8c4] animate-pulse-soft" aria-hidden="true" />
              <span className="font-heading text-[10px] font-bold tracking-[0.08em] text-[#85f8c4] uppercase sm:text-[11px]">
                {eyebrow}
              </span>
            </span>
            <h1 className="max-w-lg font-heading text-[clamp(1.65rem,4.6vw,2.6rem)] leading-[1.08] font-extrabold tracking-[-0.03em] text-white">
              {title}
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-white/75 sm:text-base">{sub}</p>
          </div>

          <div className="relative z-10 grid gap-4">
            <dl className="grid grid-cols-2 gap-2 sm:gap-3">
              {stats.map((stat, index) => (
                <div
                  key={stat.hint}
                  className="group rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/15 sm:p-4"
                >
                  <div className="flex items-center justify-between gap-1">
                    <dt className="truncate text-[9px] font-bold tracking-[0.1em] text-[#a7f3d0] uppercase sm:text-[10px]">
                      {stat.hint}
                    </dt>
                    <span className="hidden rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-bold text-white/80 sm:inline">
                      {stat.badge}
                    </span>
                  </div>
                  <dd className="mt-1 font-heading text-lg leading-tight font-extrabold text-white sm:text-2xl">
                    {stat.value}
                  </dd>
                  <dd className="mt-0.5 text-[10px] leading-snug text-white/65 sm:text-xs">{stat.caption}</dd>
                  <span
                    className={`mt-3 block h-1 w-10 rounded-full transition-all duration-500 group-hover:w-16 ${
                      index % 2 === 0 ? "bg-[#85f8c4]" : "bg-[#fbbf24]"
                    }`}
                    aria-hidden="true"
                  />
                </div>
              ))}
            </dl>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/15 pt-4 text-[11px] text-white/70 sm:text-xs">
              <span className="flex items-center gap-2">
                <Icon name="shield" size={14} className="text-[#85f8c4]" /> Sesi terenkripsi · data kemasan privat
              </span>
              <span className="flex items-center gap-2">
                <Icon name="check" size={14} className="text-[#85f8c4]" /> Poin final setelah verifikasi fisik
              </span>
            </p>
          </div>
        </aside>

        <section className="flex flex-col justify-center rounded-[2rem] border border-emerald-950/5 bg-white p-5 shadow-[0_25px_60px_-20px_rgba(2,18,12,0.18)] sm:p-8 lg:col-span-5 lg:rounded-[2.5rem] lg:p-10">
          <Link
            href="/"
            className="mb-6 inline-flex w-fit items-center gap-1.5 text-xs font-semibold text-slate-500 transition-colors duration-200 hover:text-brand sm:mb-8"
          >
            <span aria-hidden="true">←</span> Kembali ke Beranda
          </Link>
          <div className="grid gap-4 sm:gap-5">{children}</div>
        </section>
      </div>
    </main>
  );
}

export function AuthLogoRow() {
  return (
    <div className="flex items-center gap-3 lg:hidden">
      <span className="wordmark text-[var(--color-ink)]">
        Cireva<span className="wordmark-dot">.</span>
      </span>
    </div>
  );
}
