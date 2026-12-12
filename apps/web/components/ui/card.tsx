import type { HTMLAttributes, ReactNode } from "react";

export function Card({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) { return <div {...props} className={`ui-card ${className}`} />; }
export type Tone = "neutral" | "success" | "warning" | "danger" | "demo";
export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) { return <span className={`ui-badge ui-tone-${tone}`}>{children}</span>; }
export function Notice({ children, tone = "neutral", role = "status" }: { children: ReactNode; tone?: Tone; role?: "status" | "alert" }) { return <div className={`ui-notice ui-tone-${tone}`} role={role}>{children}</div>; }
