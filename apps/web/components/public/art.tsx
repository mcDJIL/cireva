import { Icon } from "./icon";

export function LeafMark({ size = 40 }: { size?: number }) {
  return <span className="leaf-mark" style={{ width: size, height: size }} aria-hidden="true"><Icon name="leaf" size={Math.round(size * 0.55)} /></span>;
}

export function ScanArt() {
  return <div className="relative grid min-h-52 place-items-center overflow-hidden rounded-[var(--radius-card)] bg-[linear-gradient(150deg,#0b3527,#02150d)] p-6" aria-hidden="true">
    <svg viewBox="0 0 200 130" className="w-full max-w-64 text-[#85f8c4]">
      <rect x="24" y="26" width="58" height="88" rx="8" fill="#10b98122" stroke="#10b98155" />
      <rect x="34" y="12" width="38" height="22" rx="6" fill="#0f2f22" stroke="#10b98155" />
      <circle cx="140" cy="78" r="30" fill="#fbbf2418" stroke="#fbbf2466" />
      <path d="M128 96c2-22 8-38 12-44 4 6 10 22 12 44" fill="#fbbf2433" stroke="#fbbf24" />
      <rect x="126" y="52" width="28" height="10" rx="4" fill="#02150d" stroke="#fbbf24" />
      <path d="M118 78h44M140 56v44" stroke="#10b98188" strokeDasharray="4 4" />
      <path d="M60 46h34M60 62h26M60 78h34M60 94h22" stroke="#10b98166" strokeLinecap="round" />
    </svg>
    <span className="ui-badge ui-tone-success absolute bottom-3 left-3">Kandidat produk · review AI</span>
  </div>;
}

export function PhoneArt() {
  return <div className="relative grid place-items-end justify-center" aria-hidden="true">
    <div className="phone-frame">
      <div className="grid gap-2 rounded-[1.2rem] bg-[#02150dbf] p-3 text-[#85f8c4]">
        <div className="flex items-center justify-between text-[.625rem]"><span>Kamera aktif</span><span className="ui-badge ui-tone-demo">Simulasi</span></div>
        <div className="grid h-24 place-items-center rounded-lg border border-[#10b98144] bg-[#10b98114]"><Icon name="scan" size={26} /></div>
        <div className="h-1.5 w-3/4 rounded-full bg-[#10b98155]" />
        <div className="h-1.5 w-1/2 rounded-full bg-[#10b98144]" />
        <div className="flex gap-2 pt-1">
          <span className="flex-1 rounded-full bg-[#10b98155] py-1 text-center text-[.625rem] text-[var(--color-on-dark)]">Pindai</span>
          <span className="flex-1 rounded-full border border-[#10b98155] py-1 text-center text-[.625rem]">Ulangi</span>
        </div>
      </div>
    </div>
  </div>;
}

export function QrArt() {
  const cells: Array<[number, number]> = [[1,1],[2,1],[3,1],[1,2],[2,2],[1,3],[3,3],[5,1],[6,1],[7,1],[6,2],[7,3],[5,3],[1,5],[2,5],[4,5],[5,5],[7,5],[1,6],[3,6],[5,6],[6,6],[7,6],[2,7],[4,7],[6,7]];
  return <div className="grid min-h-52 place-items-center rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6" aria-hidden="true">
    <svg viewBox="0 0 9 9" className="w-36 text-[var(--color-brand-deep)]" role="img">
      <rect width="9" height="9" fill="#ffffff" />
      {cells.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="currentColor" />)}
      <rect x="5.4" y="5.4" width="0.9" height="0.9" fill="#f59e0b" />
    </svg>
  </div>;
}

export function GaugeArt({ percent = 60 }: { percent?: number }) {
  const angle = Math.round(360 * percent / 100);
  return <div className="donut" role="img" aria-label={`Ilustrasi ${percent} persen`}>
    <span className="text-center text-[var(--color-on-dark)]"><strong className="block text-xl">{percent}%</strong><span className="text-[.625rem] tracking-wide uppercase">Ilustrasi</span></span>
    <span className="sr-only">{angle} derajat</span>
  </div>;
}

export function BarArt({ label }: { label: string }) {
  const bars = [38, 55, 47, 70, 62, 92];
  return <figure className="grid gap-2">
    <div className="mockup-bar h-14" aria-hidden="true">
      {bars.map((height, index) => <span key={index} style={{ height: `${height}%`, opacity: index === bars.length - 1 ? 1 : 0.55 }} />)}
    </div>
    <figcaption className="ui-field-hint">{label}</figcaption>
  </figure>;
}
