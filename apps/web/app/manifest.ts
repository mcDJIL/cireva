import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Cireva — Ekonomi Sirkular Terverifikasi",
    short_name: "Cireva",
    description:
      "Pindai kemasan skincare kosong, setorkan ke mitra terverifikasi, dan pantau insentif serta pemulihan material secara transparan.",
    lang: "id",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    theme_color: "#006948",
    background_color: "#f4f7f5",
    categories: ["business", "environment", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
