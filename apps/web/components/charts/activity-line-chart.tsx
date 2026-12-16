"use client";
import { useId, useState } from "react";

export type ActivityPoint = { label: string; value: number; detail?: string };

/** Accessible, interactive area chart. Data is passed from server components; no sample numbers. */
export function ActivityLineChart({ points, ariaLabel, unit = "kemasan" }: { points: ActivityPoint[]; ariaLabel: string; unit?: string }) {
  const [active, setActive] = useState<number | null>(null);
  const gradientId = useId();
  const W = 440, H = 190, L = 22, R = 20, T = 24, B = 36;
  const baseY = H - B;
  const max = Math.max(1, ...points.map((point) => point.value));
  const step = points.length > 1 ? (W - L - R) / (points.length - 1) : 0;
  const coords = points.map((point, index) => ({
    ...point,
    x: points.length > 1 ? L + index * step : W / 2,
    y: baseY - (point.value / max) * (baseY - T),
  }));
  const linePath = coords.reduce((path, point, index) => {
    if (index === 0) return `M${point.x.toFixed(2)},${point.y.toFixed(2)}`;
    const prev = coords[index - 1];
    const midX = (prev.x + point.x) / 2;
    return `${path} C${midX.toFixed(2)},${prev.y.toFixed(2)} ${midX.toFixed(2)},${point.y.toFixed(2)} ${point.x.toFixed(2)},${point.y.toFixed(2)}`;
  }, "");
  const areaPath = coords.length
    ? `${linePath} L${coords[coords.length - 1].x.toFixed(2)},${baseY} L${coords[0].x.toFixed(2)},${baseY} Z`
    : "";
  const hovered = active !== null ? coords[active] : null;
  const gridLines = [0.25, 0.5, 0.75, 1].map((ratio) => baseY - ratio * (baseY - T));
  const maxLabel = Math.max(...points.map((point) => point.value));

  return (
    <div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible" role="img" aria-label={ariaLabel}>
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {gridLines.map((y) => (
            <line key={y} x1={L} x2={W - R} y1={y} y2={y} stroke="#dbe9e2" strokeWidth="1" strokeDasharray="4 6" />
          ))}
          <line x1={L} x2={W - R} y1={baseY} y2={baseY} stroke="#cfe0d7" strokeWidth="1" />
          {areaPath ? <path d={areaPath} fill={`url(#${gradientId})`} className="animate-fade-up delay-200" /> : null}
          {linePath ? (
            <path d={linePath} fill="none" stroke="#006948" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="chart-line" />
          ) : null}
          {coords.map((point, index) => (
            <g key={point.label}>
              <rect
                x={Math.max(0, point.x - step / 2)}
                y={T}
                width={step || W}
                height={baseY - T}
                fill="transparent"
                onMouseEnter={() => setActive(index)}
                onMouseLeave={() => setActive(null)}
              />
              <circle
                cx={point.x}
                cy={point.y}
                r={active === index ? 6 : 4}
                fill="#ffffff"
                stroke={index === coords.length - 1 ? "#10b981" : "#006948"}
                strokeWidth="2.5"
                className="animate-pop-in transition-[r] duration-200"
                style={{ animationDelay: `${250 + index * 90}ms` }}
              />
              <text
                x={point.x}
                y={H - 10}
                textAnchor="middle"
                fontSize="10"
                fontWeight={index === coords.length - 1 ? 700 : 500}
                fill={index === coords.length - 1 ? "#006948" : "#5c6b64"}
              >
                {point.label}
              </text>
            </g>
          ))}
        </svg>
        {hovered ? (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[130%] rounded-xl border border-[#d5e7de] bg-white px-2.5 py-1.5 text-center shadow-[0_12px_24px_-12px_rgba(2,21,13,0.35)]"
            style={{ left: `${(hovered.x / W) * 100}%`, top: `${(hovered.y / H) * 100}%` }}
          >
            <p className="text-[0.625rem] font-bold tracking-wide text-[#5c6b64] uppercase">{hovered.label}</p>
            <p className="font-heading text-xs font-extrabold text-[#006948] tabular-nums">{hovered.value} {unit}</p>
            {hovered.detail ? <p className="text-[0.625rem] text-[#5c6b64]">{hovered.detail}</p> : null}
          </div>
        ) : null}
      </div>
      <div className="mt-1 flex items-center justify-between text-[0.625rem] font-semibold text-[#5c6b64]">
        <span>Puncak: {maxLabel} {unit}</span>
        <span>Data dari riwayat klaim Anda</span>
      </div>
      <details className="mt-2 text-xs text-[#5c6b64]">
        <summary className="w-fit cursor-pointer rounded-full px-2 py-1 font-semibold text-[#006948] transition-colors hover:bg-[#ecfdf5]">Lihat data tabel</summary>
        <table className="mt-2 w-full text-left text-[0.6875rem]">
          <caption className="sr-only">{ariaLabel}</caption>
          <thead><tr><th scope="col" className="py-1 pr-2 font-semibold">Bulan</th><th scope="col" className="py-1 font-semibold">{unit}</th></tr></thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.label} className="border-t border-[#e2ece6]"><td className="py-1 pr-2">{point.label}</td><td className="py-1 tabular-nums">{point.value}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
