import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/card";
import { LeafMark, PhoneArt } from "./art";
import { Icon } from "./icon";

export function AuthPanel({ eyebrow, title, sub, stats, children }: {
  eyebrow: string;
  title: ReactNode;
  sub: string;
  stats: Array<{ hint: string; value: string; caption: string; badge: string }>;
  children: ReactNode;
}) {
  return <div className="mx-auto grid w-full max-w-6xl gap-6 px-5 py-10 lg:grid-cols-2 lg:items-stretch lg:gap-8 lg:py-16">
    <aside className="hero-deep relative grid content-between gap-8 rounded-[var(--radius-card)] p-6 sm:p-10">
      <div className="grid gap-4">
        <Badge tone="demo">{eyebrow}</Badge>
        <h1 className="h-display max-w-md text-[var(--color-on-dark)]">{title}</h1>
        <p className="max-w-md text-[var(--color-muted-on-dark)]">{sub}</p>
      </div>
      <div className="hidden lg:block"><PhoneArt /></div>
      <dl className="grid gap-3 sm:grid-cols-2">
        {stats.map((stat) => <div key={stat.hint} className="stat-glass grid gap-1">
          <div className="flex items-center justify-between gap-2"><dt className="text-[.6875rem] font-bold tracking-[.12em] text-[var(--color-muted-on-dark)] uppercase">{stat.hint}</dt><Badge tone="neutral">{stat.badge}</Badge></div>
          <dd className="text-2xl font-bold text-[var(--color-on-dark)]">{stat.value}</dd>
          <dd className="ui-field-hint">{stat.caption}</dd>
        </div>)}
      </dl>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--color-line-dark)] pt-4 text-sm text-[var(--color-muted-on-dark)]">
        <span className="flex items-center gap-2"><Icon name="shield" size={16} /> Sesi terenkripsi · data kemasan privat</span>
        <span className="flex items-center gap-2"><Icon name="check" size={16} /> Poin final setelah verifikasi fisik</span>
      </p>
    </aside>
    <section className="ui-card sm:p-10">
      <Link href="/" className="ui-link mb-8 inline-flex items-center gap-2 text-sm">← Kembali ke Beranda</Link>
      <div className="ui-stack">{children}</div>
    </section>
  </div>;
}

export function AuthLogoRow() {
  return <div className="flex items-center gap-3 lg:hidden"><LeafMark size={34} /><span className="wordmark text-[var(--color-ink)]">Cireva<span className="wordmark-dot">.</span></span></div>;
}
