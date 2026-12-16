import type { MetadataRoute } from "next";

const APP_URL = process.env.APP_URL?.startsWith("http") ? process.env.APP_URL.replace(/\/$/, "") : "https://cireva.site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/fitur", "/cara-kerja", "/bisnis", "/kalkulator", "/kemitraan"],
        // Authenticated workspaces, APIs and auth flows hold no indexable content.
        disallow: ["/app", "/partner", "/brand", "/admin", "/api/", "/auth/", "/login", "/register", "/offline", "/t03-shell-check"],
      },
    ],
    sitemap: `${APP_URL}/sitemap.xml`,
  };
}
