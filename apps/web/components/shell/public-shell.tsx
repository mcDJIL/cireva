import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { getViewer } from "@/lib/auth/session";
import { PUBLIC_NAV } from "@/lib/ui/navigation";
import { Brand } from "./brand";
import { Navigation } from "./navigation";
import { MobileNavigation } from "./mobile-navigation";
import { buttonClass } from "@/components/ui/button";
import { Icon } from "@/components/public/icon";

const HEADER_NAV = PUBLIC_NAV.filter((item) => item.href !== "/kemitraan");

const FOOTER_COLUMNS: Array<{ title: string; links: Array<{ href: string; label: string }> }> = [
  {
    title: "Platform",
    links: [
      { href: "/", label: "Beranda" },
      { href: "/fitur", label: "Fitur Bento" },
      { href: "/cara-kerja", label: "Cara Kerja" },
    ],
  },
  {
    title: "Solusi",
    links: [
      { href: "/bisnis", label: "Bisnis B2B" },
      { href: "/kalkulator", label: "Kalkulator Dampak" },
      { href: "/kemitraan", label: "Ajukan Kemitraan" },
    ],
  },
];

export function PublicShell({ children }: { children: ReactNode }) {
  // Render the frame exactly once. Only the viewer-dependent header actions
  // suspend, so children and the <main> landmark are never duplicated during
  // streaming.
  return (
    <div className="public-shell flex min-h-dvh flex-col bg-cream">
      <a href="#main-content" className="skip-link">Lewati ke konten</a>
      <header className="public-header on-dark sticky top-0 z-40 border-b border-emerald-400/15 bg-pine/95 text-[#f5fff7] shadow-[0_4px_24px_rgba(2,18,12,0.4)] backdrop-blur-xl">
        <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center justify-between gap-2 px-3 py-2 sm:gap-4 sm:px-5 lg:px-8">
          <Brand className="shrink-0 !text-[1.4rem]" />
          <Navigation
            items={[...HEADER_NAV]}
            label="Navigasi publik"
            className="public-nav public-desktop-nav"
          />
          <Suspense
            fallback={
              <div className="public-header-actions flex items-center gap-2">
                <Link
                  href="/register"
                  className={`${buttonClass("accent")} public-cta shadow-[0_0_20px_rgba(251,191,36,0.25)]`}
                  aria-label="Pindai Sekarang"
                >
                  <Icon name="scan" size={16} />
                  <span className="public-cta-label">Pindai Sekarang</span>
                </Link>
              </div>
            }
          >
            <PublicHeaderActions />
          </Suspense>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="public-main flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}

async function PublicHeaderActions() {
  let home: string | null = null;
  try {
    home = (await getViewer())?.home ?? null;
  } catch {
    /* Keep public navigation usable during profile outages. */
  }
  return (
    <div className="public-header-actions flex items-center gap-1.5 sm:gap-2">
      {!home ? (
        <Link href="/login" className={`${buttonClass("ghost")} public-login text-[#d1fae5] hover:bg-white/10`}>
          Masuk
        </Link>
      ) : null}
      <Link
        href={home ?? "/register"}
        className={`${buttonClass("accent")} public-cta shadow-[0_0_20px_rgba(251,191,36,0.25)]`}
        aria-label={home ? "Ruang kerja saya" : "Pindai Sekarang"}
      >
        {home ? (
          <>
            <Icon name="user" size={16} />
            <span className="public-cta-label">Ruang kerja saya</span>
          </>
        ) : (
          <>
            <Icon name="scan" size={16} />
            <span className="public-cta-label">Pindai Sekarang</span>
          </>
        )}
      </Link>
      <MobileNavigation title="Navigasi Cireva">
        <Navigation items={[...PUBLIC_NAV]} label="Navigasi publik seluler" className="public-drawer-links" />
        <div className="public-drawer-links grid gap-3 border-t border-[var(--color-line-dark)]">
          <Link href={home ?? "/login"} className="ui-button ui-button-ghost">
            {home ? "Ruang kerja saya" : "Masuk"}
          </Link>
          {!home ? <Link href="/register" className="ui-button ui-button-accent">Pindai Sekarang</Link> : null}
        </div>
      </MobileNavigation>
    </div>
  );
}

function PublicFooter() {
  return (
    <footer className="public-footer on-dark bg-forest-deep text-[#f5fff7]">
      <div className="mx-auto grid w-full max-w-7xl gap-8 px-5 py-12 sm:px-8 lg:grid-cols-[1.6fr_1fr_1fr_1.15fr] lg:gap-10 lg:px-8">
        <div className="grid content-start gap-4">
          <Brand />
          <p className="max-w-sm text-sm leading-relaxed text-[#95d3ba]">
            Kenali kemasan, serahkan ke titik mitra, dan lacak poin serta pemulihan material secara transparan.
          </p>
          <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-[#a7f3d0]">
            <span className="rounded-full border border-emerald-400/20 bg-white/5 px-3 py-1">Demo kompetisi</span>
            <span className="rounded-full border border-emerald-400/20 bg-white/5 px-3 py-1">Insentif simulasi</span>
          </div>
        </div>
        {FOOTER_COLUMNS.map((column) => (
          <nav key={column.title} aria-label={`Tautan ${column.title}`} className="grid content-start gap-3">
            <p className="text-[11px] font-bold tracking-[0.14em] text-[#95d3ba] uppercase">{column.title}</p>
            {column.links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="w-fit text-sm text-[#e6fff1] transition-colors duration-200 hover:text-[#85f8c4]"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        ))}
        <div className="grid content-start gap-3">
          <p className="text-[11px] font-bold tracking-[0.14em] text-[#95d3ba] uppercase">Mulai</p>
          <p className="text-sm leading-relaxed text-[#95d3ba]">
            Daftar sebagai konsumen untuk mencoba alur verifikasi demo.
          </p>
          <Link href="/register" className={`${buttonClass("accent")} w-fit`}>
            Daftar konsumen
          </Link>
          <Link href="/login" className="w-fit text-sm font-semibold text-[#e6fff1] hover:text-[#85f8c4]">
            Sudah punya akun? Masuk →
          </Link>
        </div>
        <div className="col-span-full flex flex-wrap justify-between gap-3 border-t border-emerald-400/15 pt-6 text-xs text-[#95d3ba]">
          <span>© 2026 Cireva · Demo kompetisi · insentif berupa simulasi.</span>
          <span>Data pendukung laporan EPR · bukan sertifikasi resmi.</span>
        </div>
      </div>
    </footer>
  );
}
