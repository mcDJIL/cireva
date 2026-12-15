import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/card";
import { Icon } from "./icon";

export function Eyebrow({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "demo" }) {
  return <Badge tone={tone}>{children}</Badge>;
}

export function SectionHead({
  eyebrow,
  title,
  sub,
  align = "center",
  demo,
}: {
  eyebrow: string;
  title: ReactNode;
  sub?: string;
  align?: "center" | "start";
  demo?: boolean;
}) {
  return (
    <div className={`grid gap-4 ${align === "center" ? "justify-items-center text-center" : ""}`}>
      <Eyebrow tone={demo ? "demo" : "neutral"}>{eyebrow}</Eyebrow>
      <h2 className="h-section max-w-3xl text-balance">{title}</h2>
      {sub ? <p className="ui-muted max-w-2xl">{sub}</p> : null}
    </div>
  );
}

export function Chip({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return <span className="ui-chip">{icon}{children}</span>;
}

export function CTAButton({
  href,
  children,
  variant = "accent",
}: {
  href: string;
  children: ReactNode;
  variant?: "accent" | "primary" | "secondary";
}) {
  return <Link href={href} className={`ui-button ui-button-${variant} px-5`}>{children}</Link>;
}

export function FaqItem({
  question,
  children,
  open = false,
}: {
  question: string;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <details
      className="group rounded-2xl border border-emerald-950/10 bg-white shadow-[0_8px_30px_rgba(2,18,12,0.04)] transition-all duration-300 open:border-emerald-600/20 open:shadow-[0_14px_44px_rgba(0,105,72,0.10)]"
      open={open}
    >
      <summary className="flex list-none cursor-pointer items-center justify-between gap-4 p-4 font-heading text-sm font-bold text-inkdark marker:content-none sm:p-5 sm:text-base [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 items-center gap-3">
          <span className="grid size-9 flex-none place-items-center rounded-xl bg-emerald-50 text-brand transition-colors duration-300 group-open:bg-brand group-open:text-white">
            <Icon name="leaf" size={17} />
          </span>
          <span className="min-w-0">{question}</span>
        </span>
        <span className="grid size-8 flex-none place-items-center rounded-full bg-emerald-50 text-brand transition-all duration-300 group-open:rotate-180 group-open:bg-brand group-open:text-white">
          <Icon name="chevron" size={16} />
        </span>
      </summary>
      <div className="border-t border-emerald-950/10 px-4 pb-5 pt-4 text-sm leading-relaxed text-slate-600 sm:px-5 sm:pl-[4.25rem]">
        {children}
      </div>
    </details>
  );
}

export function FictionalBrands({ names, label }: { names: string[]; label: string }) {
  return (
    <div className="grid justify-items-center gap-3">
      <p className="text-[.6875rem] font-semibold tracking-[.14em] text-[var(--color-muted)] uppercase">{label}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {names.map((name) => <span key={name} className="ui-chip">{name}</span>)}
      </div>
      <p className="ui-field-hint">Mitra fiktif untuk demo · belum ada kemitraan nyata.</p>
    </div>
  );
}
