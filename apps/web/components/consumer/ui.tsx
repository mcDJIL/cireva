import type { HTMLAttributes, ReactNode } from "react";
import { Icon } from "@/components/public/icon";

export type IconName = Parameters<typeof Icon>[0]["name"];

export function Panel({ className = "", children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={`min-w-0 rounded-[1.5rem] border border-[#e2ece6] bg-white shadow-[0_10px_30px_-18px_rgba(2,21,13,0.25)] ${className}`}>
      {children}
    </div>
  );
}

const TILE_TONES = {
  emerald: "bg-[#ecfdf5] text-[#006948]",
  mint: "bg-[#d1fae5] text-[#047857]",
  gold: "bg-[#fffbeb] text-[#b15f00]",
  sky: "bg-[#eff6ff] text-[#075985]",
} as const;

export function IconTile({ icon, tone = "emerald", size = "md" }: { icon: IconName; tone?: keyof typeof TILE_TONES; size?: "sm" | "md" | "lg" }) {
  const box = size === "lg" ? "size-12" : size === "sm" ? "size-8" : "size-10";
  const glyph = size === "lg" ? 22 : size === "sm" ? 14 : 18;
  return (
    <span className={`grid ${box} flex-none place-items-center rounded-2xl ${TILE_TONES[tone]}`} aria-hidden="true">
      <Icon name={icon} size={glyph} />
    </span>
  );
}

const STRIP_TONES = {
  emerald: "bg-[linear-gradient(90deg,#10b981,#34d399)]",
  gold: "bg-[linear-gradient(90deg,#fbbf24,#f59e0b)]",
  sky: "bg-[linear-gradient(90deg,#0ea5e9,#38bdf8)]",
} as const;

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "emerald",
  delay = 0,
  children,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon: IconName;
  tone?: keyof typeof TILE_TONES;
  delay?: number;
  children?: ReactNode;
}) {
  return (
    <div
      style={{ animationDelay: `${delay}ms` }}
      className="animate-fade-up group relative min-w-0 overflow-hidden rounded-[1.5rem] border border-[#e2ece6] bg-white p-4 shadow-[0_10px_30px_-18px_rgba(2,21,13,0.25)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_36px_-18px_rgba(2,21,13,0.3)] sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-[0.625rem] font-bold tracking-[0.14em] text-[#5c6b64] uppercase">{label}</p>
        <IconTile icon={icon} tone={tone} size="sm" />
      </div>
      <div className="mt-2 font-heading text-[1.75rem] leading-none font-extrabold tracking-[-0.03em] text-[#131b2e] tabular-nums">{value}</div>
      {hint ? <p className="mt-2 text-xs leading-relaxed text-[#5c6b64]">{hint}</p> : null}
      {children}
      <span className={`absolute inset-x-0 bottom-0 h-1 origin-left scale-x-75 transition-transform duration-500 group-hover:scale-x-100 ${STRIP_TONES[tone === "mint" ? "emerald" : tone]}`} aria-hidden="true" />
    </div>
  );
}

export function EmptyState({ icon = "leaf", title, body, children }: { icon?: IconName; title: string; body: string; children?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-2 rounded-[1.25rem] border border-dashed border-[#cfe0d7] bg-[#f8fbf9] px-4 py-8 text-center">
      <IconTile icon={icon} tone="emerald" size="lg" />
      <p className="font-heading text-sm font-bold text-[#131b2e]">{title}</p>
      <p className="max-w-sm text-xs leading-relaxed text-[#5c6b64]">{body}</p>
      {children}
    </div>
  );
}

/** Deep-green banner used by History/Scan headers; decorative art is clipped inside the rounded card. */
export function DeepBanner({ eyebrow, title, description, children, watermark = true }: { eyebrow: string; title: ReactNode; description: string; children?: ReactNode; watermark?: boolean }) {
  return (
    <section className="animate-fade-up relative overflow-hidden rounded-[1.75rem] bg-[linear-gradient(135deg,#006948_0%,#004f35_48%,#003826_100%)] px-5 py-6 text-[#f5fff7] shadow-[0_20px_44px_-22px_rgba(0,56,38,0.75)] sm:px-8 sm:py-8">
      <div className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-[#10b9812e] blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-24 -left-10 size-56 rounded-full bg-[#fbbf2414] blur-3xl" aria-hidden="true" />
      {watermark ? (
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute right-4 bottom-0 h-40 w-40 text-white/[0.07] sm:h-56 sm:w-56" fill="currentColor" aria-hidden="true">
          <path d="M100 20C50 40 30 80 40 130c50-4 92-36 110-90-20-8-36-14-50-20Zm0 180c-30 0-56-12-72-30 34 2 62-8 84-30-6 24-8 44-12 60Z" />
        </svg>
      ) : null}
      <div className="relative z-10 grid gap-4">
        <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.625rem] font-bold tracking-[0.14em] text-[#85f8c4] uppercase backdrop-blur">
          <span className="size-1.5 rounded-full bg-[#85f8c4]" aria-hidden="true" />
          {eyebrow}
        </span>
        <div className="grid gap-2">
          <h1 className="font-heading text-[clamp(1.55rem,4vw,2.35rem)] leading-tight font-extrabold tracking-[-0.035em] text-white">{title}</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[#c7e6d8]">{description}</p>
        </div>
        {children}
      </div>
    </section>
  );
}
