import type { ReactNode } from "react";

/**
 * Layout wrapper for public sections. Kept as a plain server component so
 * content is always visible for printing, screenshots and reduced-motion users;
 * interactive motion lives on hover/focus and CSS keyframes inside each section.
 */
export function Reveal({
  children,
  className = "",
  delay: _delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return <div className={className}>{children}</div>;
}
