import type { MetadataRoute } from "next";

const APP_URL = process.env.APP_URL?.startsWith("http") ? process.env.APP_URL.replace(/\/$/, "") : "https://cireva.site";

export default function sitemap(): MetadataRoute.Sitemap {
  // Public marketing routes only; dashboards and APIs stay unindexed.
  const routes = ["", "/fitur", "/cara-kerja", "/bisnis", "/kalkulator", "/kemitraan"];
  const lastModified = new Date();
  return routes.map((route) => ({
    url: `${APP_URL}${route}`,
    lastModified,
    changeFrequency: route === "" ? "weekly" : "monthly",
    priority: route === "" ? 1 : 0.7,
  }));
}
