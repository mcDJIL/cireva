import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "accent";
export function buttonClass(variant: ButtonVariant = "primary", className = "") {
  return `ui-button ui-button-${variant} ${className}`.trim();
}
export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; loading?: boolean; loadingLabel?: string };
export function Button({ variant, loading = false, loadingLabel = "Memuat…", disabled, children, className, type = "button", ...props }: ButtonProps) {
  return <button {...props} type={type} className={buttonClass(variant, className)} disabled={disabled || loading} aria-busy={loading || undefined}>
    {loading ? <><span className="ui-spinner" aria-hidden="true" />{loadingLabel}</> : children}
  </button>;
}
export function IconButton({ label, children, className = "", ...props }: Omit<ButtonProps, "children" | "aria-label"> & { label: string; children: ReactNode }) {
  return <Button {...props} aria-label={label} className={`ui-icon-button ${className}`}>{children}</Button>;
}
