import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Cireva — Ekonomi Sirkular Terverifikasi";

export default function OpengraphImage() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg, #006948 0%, #004f35 48%, #003826 100%)", color: "#f5fff7", fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <div style={{ width: 64, height: 64, borderRadius: 16, background: "#04160e", display: "flex", alignItems: "center", justifyContent: "center", border: "3px solid #fbbf24" }}>
          <svg width="40" height="40" viewBox="0 0 64 64">
            <circle cx="32" cy="32" r="21" fill="none" stroke="#fbbf24" strokeWidth="5" strokeLinecap="round" strokeDasharray="98 34" transform="rotate(-48 32 32)" />
            <path d="M41 16c-13 1-22 8.5-22 20 0 5.5 3.2 9.8 7.6 11.8.3-11.6 6.3-18.2 15.2-21.4-7.8 4.2-12 9.8-13 19.6 9.7-1 18.2-7.4 20.4-17 .8-4 .1-8.2-1.4-12.4-2.4-.4-4.6-.6-6.8-.6Z" fill="#f5fff7" />
          </svg>
        </div>
        <span style={{ fontSize: 40, fontWeight: 800, letterSpacing: -2 }}>cireva</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <p style={{ fontSize: 64, fontWeight: 800, lineHeight: 1.1, margin: 0, letterSpacing: -2, color: "#ffffff" }}>
          Ekonomi sirkular<br />kemasan yang <span style={{ color: "#85f8c4" }}>terverifikasi</span>
        </p>
        <p style={{ fontSize: 28, margin: 0, color: "#c7e6d8", maxWidth: 900 }}>
          Pindai, setorkan ke mitra, dan lacak pemulihan material — dihitung dari verifikasi fisik, bukan estimasi.
        </p>
      </div>
      <div style={{ display: "flex", gap: 16 }}>
        <span style={{ fontSize: 22, padding: "10px 24px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(255,255,255,0.1)", color: "#85f8c4" }}>cireva.site</span>
        <span style={{ fontSize: 22, padding: "10px 24px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(255,255,255,0.1)", color: "#e6fff2" }}>SDG 8 · Ekonomi Digital</span>
      </div>
    </div>,
    size
  );
}
