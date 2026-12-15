import type { SVGProps } from "react";

const PATHS: Record<string, string> = {
  leaf: "M11 20A7 7 0 0 1 4 13c0-4 3-8 9-10 4 6 5 10 3 13a7 7 0 0 1-5 4Zm0 0c0-4 1-7 4-10",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  check: "m4 12 5 5L20 6",
  chevron: "m6 9 6 6 6-6",
  close: "M6 6l12 12M18 6 6 18",
  shield: "M12 3l8 3v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-3Z",
  bolt: "M13 2 4 14h6l-1 8 9-12h-6l1-8Z",
  qr: "M4 4h6v6H4V4Zm10 0h6v6h-6V4ZM4 14h6v6H4v-6Zm10 0h3m3 0v3m0 3h-6v-3",
  pin: "M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11Zm0-8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  scale: "M12 3v18M5 7h14M7 7l-3 6a3.5 3.5 0 0 0 6 0L7 7Zm10 0-3 6a3.5 3.5 0 0 0 6 0l-3-6Z",
  chart: "M4 20V10m5 10V4m5 16v-7m5 7V8",
  spark: "M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5Z",
  lock: "M6 11V8a6 6 0 0 1 12 0v3M5 11h14v10H5V11Z",
  mail: "M3 6h18v12H3V6Zm0 0 9 7 9-7",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9a8 8 0 0 1 16 0",
  coins: "M8 21a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm9-4a5 5 0 1 0-3-9 5 5 0 0 0-2 1M9 16h.01",
  box: "m3 8 9-5 9 5v8l-9 5-9-5V8Zm9 13V8m9 0-9 5-9-5",
  scan: "M4 8V5a1 1 0 0 1 1-1h3m8 0h3a1 1 0 0 1 1 1v3m0 8v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3m-1-4h18",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7-3a7 7 0 0 0-.1-1.2l2-1.5-2-3.5-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.5 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.5 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.5-2-1.5c.1-.4.1-.8.1-1.2Z",
  doc: "M7 3h7l4 4v14H7V3Zm7 0v4h4M10 12h5m-5 4h5",
  recycle: "M7 19a2 2 0 1 1-2-2l2-3.5M5 17h5m7 2a2 2 0 1 0 2-2l-2-3.5M17 19h-5M12 3l2.5 4.5M9.5 7.5 12 3m0 0 2.5 4.5M12 3 9.5 7.5",
  eye: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
};

export function Icon({ name, size = 18, ...props }: { name: keyof typeof PATHS; size?: number } & SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><path d={PATHS[name]} /></svg>;
}
