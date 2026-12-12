import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { getViewer } from "@/lib/auth/session";
import { Brand } from "./brand";
import { Navigation } from "./navigation";
import { MobileNavigation } from "./mobile-navigation";
import { buttonClass } from "@/components/ui/button";

export function PublicShell({ children }: { children: ReactNode }) {
 return <Suspense fallback={<PublicFrame home={null}>{children}</PublicFrame>}><ResolvedPublicShell>{children}</ResolvedPublicShell></Suspense>;
}
async function ResolvedPublicShell({ children }: { children: ReactNode }) {
 let home: string | null = null;
 try { home = (await getViewer())?.home ?? null; } catch { /* Keep public navigation usable during profile outages. */ }
 return <PublicFrame home={home}>{children}</PublicFrame>;
}
function PublicFrame({ home, children }: { home: string | null; children: ReactNode }) {
 const items = [{ href: "/", label: "Beranda" }, { href: home ?? "/login", label: home ? "Ruang kerja saya" : "Masuk" }, ...(!home ? [{ href: "/register", label: "Daftar konsumen" }] : [])];
 return <div className="public-shell">
  <a href="#main-content" className="skip-link">Lewati ke konten</a>
  <header className="public-header on-dark"><div className="public-header-inner">
   <Brand />
   <Navigation items={[items[0]]} label="Navigasi publik" className="public-nav public-desktop-nav" exact />
   <div className="public-header-actions">
    {!home ? <Link href="/login" className={`${buttonClass("ghost")} public-login`}>Masuk</Link> : null}
    <Link href={home ?? "/register"} className={buttonClass("accent")}>{home ? "Ruang kerja saya" : "Daftar"}</Link>
    <MobileNavigation title="Navigasi Cireva"><Navigation items={items} label="Navigasi publik seluler" className="public-drawer-links" exact /></MobileNavigation>
   </div>
  </div></header>
  <main id="main-content" tabIndex={-1} className="public-main">{children}</main>
  <footer className="public-footer on-dark"><div className="public-footer-inner">
   <div><Brand /><p className="public-footer-copy">Kenali kemasan, serahkan ke mitra, dan lacak insentif serta pemulihan material secara transparan.</p></div>
   <Navigation items={items} label="Navigasi footer" className="public-footer-nav" exact />
   <div className="public-footer-bottom"><span>Cireva · Circular Economy, Reimagined.</span><span>Demo · insentif berupa simulasi</span></div>
  </div></footer>
 </div>;
}
