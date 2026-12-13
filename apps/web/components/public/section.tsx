import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/card";
import { Icon } from "./icon";

export function Eyebrow({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "demo" }) {
  return <Badge tone={tone}>{children}</Badge>;
}

export function SectionHead({ eyebrow, title, sub, align = "center", demo }: { eyebrow: string; title: ReactNode; sub?: string; align?: "center" | "start"; demo?: boolean }) {
  return <div className={`grid gap-4 ${align === "center" ? "justify-items-center text-center" : ""}`}>
    <Eyebrow tone={demo ? "demo" : "neutral"}>{eyebrow}</Eyebrow>
    <h2 className="h-section max-w-3xl text-balance">{title}</h2>
    {sub ? <p className="ui-muted max-w-2xl">{sub}</p> : null}
  </div>;
}

export function Chip({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return <span className="ui-chip">{icon}{children}</span>;
}

export function CTAButton({ href, children, variant = "accent" }: { href: string; children: ReactNode; variant?: "accent" | "primary" | "secondary" }) {
  return <Link href={href} className={`ui-button ui-button-${variant} px-5`}>{children}</Link>;
}

export function FaqItem({ question, children, open = false }: { question: string; children: ReactNode; open?: boolean }) {
  return <details className="faq-item" open={open}>
    <summary>
      <span>{question}</span>
      <Icon name="chevron" className="faq-chevron" />
    </summary>
    <div className="faq-body">{children}</div>
  </details>;
}

export function FictionalBrands({ names, label }: { names: string[]; label: string }) {
  return <div className="grid justify-items-center gap-3">
    <p className="text-[.6875rem] font-semibold tracking-[.14em] text-[var(--color-muted)] uppercase">{label}</p>
    <div className="flex flex-wrap justify-center gap-2">
      {names.map((name) => <span key={name} className="ui-chip">{name}</span>)}
    </div>
    <p className="ui-field-hint">Mitra fiktif untuk demo · belum ada kemitraan nyata.</p>
  </div>;
}
