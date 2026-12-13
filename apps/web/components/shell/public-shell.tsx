import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { getViewer } from "@/lib/auth/session";
import { PUBLIC_NAV } from "@/lib/ui/navigation";
import { Brand } from "./brand";
import { Navigation } from "./navigation";
import { MobileNavigation } from "./mobile-navigation";
import { buttonClass } from "@/components/ui/button";
import { Icon } from "@/components/public/icon";

const FOOTER_COLUMNS: Array<{ title: string; links: Array<{ href: string; label: string }> }> = [
  { title: "Platform", links: [{ href: "/", label: "Beranda" }, { href: "/fitur", label: "Fitur Bento" }, { href: "/cara-kerja", label: "Cara Kerja" }] },
  { title: "Solusi", links: [{ href: "/bisnis", label: "Bisnis & Brand" }, { href: "/kalkulator", label: "Kalkulator Dampak" }, { href: "/login", label: "Masuk" }] },
];

export function PublicShell({ children }: { children: ReactNode }) {
  // Render the frame exactly once. Only the viewer-dependent header actions
  // suspend, so children and the <main> landmark are never duplicated during
  // streaming (previously the fallback and resolved frame both rendered).
  return <div className="public-shell">
    <a href="#main-content" className="skip-link">Lewati ke konten</a>
    <header className="public-header on-dark"><div className="public-header-inner">
      <Brand />
      <Navigation items={[...PUBLIC_NAV]} label="Navigasi publik" className="public-nav public-desktop-nav" />
      <Suspense fallback={<div className="public-header-actions"><Link href="/register" className={`${buttonClass("accent")} public-cta`} aria-label="Pindai Sekarang"><Icon name="scan" size={16} /><span className="public-cta-label">Pindai Sekarang</span></Link></div>}>
        <PublicHeaderActions />
      </Suspense>
    </div></header>
    <main id="main-content" tabIndex={-1} className="public-main">{children}</main>
    <PublicFooter />
  </div>;
}
async function PublicHeaderActions() {
  let home: string | null = null;
  try { home = (await getViewer())?.home ?? null; } catch { /* Keep public navigation usable during profile outages. */ }
  return <div className="public-header-actions">
    {!home ? <Link href="/login" className={`${buttonClass("ghost")} public-login`}>Masuk</Link> : null}
    <Link href={home ?? "/register"} className={`${buttonClass("accent")} public-cta`} aria-label={home ? "Ruang kerja saya" : "Pindai Sekarang"}>
      {home ? <><Icon name="user" size={16} /><span className="public-cta-label">Ruang kerja saya</span></> : <><Icon name="scan" size={16} /><span className="public-cta-label">Pindai Sekarang</span></>}
    </Link>
    <MobileNavigation title="Navigasi Cireva">
      <Navigation items={[...PUBLIC_NAV]} label="Navigasi publik seluler" className="public-drawer-links" />
      <div className="public-drawer-links border-t border-[var(--color-line-dark)]">
        <Link href={home ?? "/login"} className="ui-button ui-button-ghost">{home ? "Ruang kerja saya" : "Masuk"}</Link>
        {!home ? <Link href="/register" className="ui-button ui-button-accent">Pindai Sekarang</Link> : null}
      </div>
    </MobileNavigation>
  </div>;
}
function PublicFooter() {
  return <footer className="public-footer on-dark"><div className="public-footer-inner">
      <div className="grid content-start gap-4"><Brand /><p className="public-footer-copy">Kenali kemasan, serahkan ke titik mitra, dan lacak poin serta pemulihan material secara transparan.</p></div>
      {FOOTER_COLUMNS.map((column) => <nav key={column.title} aria-label={`Tautan ${column.title}`} className="grid content-start gap-3">
        <p className="text-[.6875rem] font-bold tracking-[.14em] text-[var(--color-muted-on-dark)] uppercase">{column.title}</p>
        {column.links.map((link) => <Link key={link.href} href={link.href} className="text-sm text-[var(--color-on-dark)] hover:underline">{link.label}</Link>)}
      </nav>)}
      <div className="grid content-start gap-3">
        <p className="text-[.6875rem] font-bold tracking-[.14em] text-[var(--color-muted-on-dark)] uppercase">Mulai</p>
        <p className="text-sm text-[var(--color-muted-on-dark)]">Daftar sebagai konsumen untuk mencoba alur verifikasi demo.</p>
        <Link href="/register" className={`${buttonClass("secondary")} w-fit`}>Daftar konsumen</Link>
      </div>
      <div className="public-footer-bottom">
        <span>© 2026 Cireva · Demo kompetisi · insentif berupa simulasi.</span>
        <span>Data pendukung laporan EPR · bukan sertifikasi resmi.</span>
      </div>
    </div></footer>;
}
