import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { PwaRegister } from "@/components/public/pwa-register";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

const APP_URL = process.env.APP_URL?.startsWith("http") ? process.env.APP_URL.replace(/\/$/, "") : "https://cireva.site";
const DESCRIPTION =
  "Platform ekonomi sirkular terverifikasi untuk kemasan skincare lokal: pindai, serahkan ke mitra, dan lacak insentif serta pemulihan material.";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: "Cireva — Circular Economy, Reimagined.",
    template: "%s · Cireva",
  },
  description: DESCRIPTION,
  applicationName: "Cireva",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "Cireva",
    locale: "id_ID",
    url: APP_URL,
    title: "Cireva — Circular Economy, Reimagined.",
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: "Cireva — Circular Economy, Reimagined.",
    description: DESCRIPTION,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Cireva",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#006948",
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="id"
      className={`${inter.variable} ${jakarta.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}<PwaRegister /></body>
    </html>
  );
}
