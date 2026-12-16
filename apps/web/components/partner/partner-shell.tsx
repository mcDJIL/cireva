import Link from "next/link";
import type { ReactNode } from "react";
import type { Viewer } from "@/lib/auth/session";
import { WORKSPACES, workspaceNavigation, availableWorkspaces } from "@/lib/ui/navigation";
import { LogoutButton } from "@/components/auth/logout-button";
import { Brand } from "@/components/shell/brand";
import { MobileNavigation } from "@/components/shell/mobile-navigation";
import { Icon } from "@/components/public/icon";
import { PartnerNav } from "./partner-nav";
import { PartnerTopbarTitle } from "./partner-topbar-title";

type ShellViewer = Pick<Viewer, "displayName" | "roles" | "memberships">;

function PartnerSidebar({ viewer }: { viewer: ShellViewer }) {
  const others = availableWorkspaces(viewer.roles).filter((key) => key !== "partner");
  const initial = Array.from(viewer.displayName.trim())[0]?.toLocaleUpperCase("id-ID") || "M";
  const orgName = viewer.memberships.find((membership) => membership.role === "PARTNER")?.orgName ?? "Organisasi mitra";
  return (
    <div className="on-dark flex h-full min-h-0 flex-col gap-7 bg-[linear-gradient(180deg,#003826_0%,#00281b_100%)] p-5 text-[#f5fff7] sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <Brand href="/partner" />
        <span className="rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-[0.625rem] font-bold tracking-[0.12em] text-[#85f8c4] uppercase">Mitra</span>
      </div>

      <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] p-3">
        <span className="grid size-10 flex-none place-items-center rounded-full bg-[linear-gradient(135deg,#fcd34d,#f59e0b)] font-heading text-sm font-extrabold text-[#3b2500]" aria-hidden="true">{initial}</span>
        <div className="min-w-0">
          <p className="truncate font-heading text-sm font-bold text-white">{viewer.displayName}</p>
          <p className="truncate text-[0.6875rem] text-[#95d3ba]">{orgName}</p>
        </div>
      </div>

      <div className="grid gap-2">
        <p className="px-4 text-[0.625rem] font-bold tracking-[0.16em] text-[#6fb79a] uppercase">Menu utama</p>
        <PartnerNav items={workspaceNavigation("partner")} label="Navigasi ruang mitra" />
      </div>

      {others.length ? (
        <div className="grid gap-2">
          <p className="px-4 text-[0.625rem] font-bold tracking-[0.16em] text-[#6fb79a] uppercase">Ruang kerja lainnya</p>
          <nav aria-label="Pindah ruang kerja" className="flex flex-col gap-1.5">
            {others.map((key) => (
              <Link key={key} href={WORKSPACES[key].href} className="flex min-h-11 items-center gap-3 rounded-full px-4 py-2.5 text-sm font-semibold text-[#a7cdbd] transition-all duration-300 hover:translate-x-1 hover:bg-white/10 hover:text-white">
                <span className="grid size-7 place-items-center rounded-full bg-white/5 text-[#85f8c4]" aria-hidden="true"><Icon name="arrow" size={15} /></span>
                <span className="truncate">{WORKSPACES[key].label}</span>
              </Link>
            ))}
          </nav>
        </div>
      ) : null}

      <div className="mt-auto grid gap-2 border-t border-white/10 pt-5">
        <Link href="/" className="flex min-h-11 items-center gap-3 rounded-full px-4 py-2.5 text-sm font-semibold text-[#a7cdbd] transition-all duration-300 hover:bg-white/10 hover:text-white">
          <span className="grid size-7 place-items-center rounded-full bg-white/5 text-[#85f8c4]" aria-hidden="true"><Icon name="leaf" size={15} /></span>
          <span>Situs Cireva</span>
        </Link>
        <div className="[&_button]:!min-h-11 [&_button]:!w-full [&_button]:!justify-start [&_button]:!rounded-full [&_button]:!border-0 [&_button]:!bg-transparent [&_button]:!px-4 [&_button]:!py-2.5 [&_button]:!text-sm [&_button]:!font-semibold [&_button]:!text-[#a7cdbd] [&_button]:hover:!bg-white/10 [&_button]:hover:!text-white">
          <LogoutButton variant="ghost" icon />
        </div>
      </div>
    </div>
  );
}

export function PartnerShell({ viewer, children }: { viewer: ShellViewer; children: ReactNode }) {
  const initial = Array.from(viewer.displayName.trim())[0]?.toLocaleUpperCase("id-ID") || "M";
  const orgName = viewer.memberships.find((membership) => membership.role === "PARTNER")?.orgName ?? "Organisasi mitra";
  return (
    <div className="partner-shell min-h-dvh bg-[#f4f7f5] text-[#131b2e] lg:grid lg:grid-cols-[18rem_minmax(0,1fr)]">
      <a href="#main-content" className="skip-link">Lewati ke konten</a>
      <aside className="sticky top-0 hidden h-dvh overflow-y-auto lg:block" aria-label="Sidebar">
        <PartnerSidebar viewer={viewer} />
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-2 border-b border-[#e2ece6] bg-white/85 px-4 py-2.5 backdrop-blur-xl sm:gap-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <MobileNavigation title="Ruang mitra">
              <PartnerSidebar viewer={viewer} />
            </MobileNavigation>
            <div className="min-w-0">
              <PartnerTopbarTitle />
              <p className="hidden truncate text-[0.6875rem] text-[#5c6b64] sm:block">Mode akun · operasional mitra</p>
            </div>
          </div>
          <Link href="/partner/profile" className="group flex min-w-0 max-w-[55%] items-center gap-2 rounded-full border border-[#e2ece6] bg-white py-1.5 pr-3 pl-1.5 shadow-[0_4px_14px_rgba(2,21,13,0.04)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#10b98166] hover:shadow-[0_10px_22px_rgba(2,21,13,0.08)] sm:gap-3 sm:pr-4">
            <span className="grid size-8 flex-none place-items-center rounded-full bg-[linear-gradient(135deg,#006948,#10b981)] font-heading text-xs font-bold text-white" aria-hidden="true">{initial}</span>
            <span className="hidden min-w-0 sm:block">
              <span className="block truncate font-heading text-xs font-bold text-[#131b2e]">{viewer.displayName}</span>
              <span className="block truncate text-[0.625rem] font-semibold tracking-wide text-[#006948]">{orgName}</span>
            </span>
            <span className="hidden rounded-full bg-[#ecfdf5] px-2 py-0.5 text-[0.625rem] font-bold text-[#006948] md:inline-flex">Mitra</span>
          </Link>
        </header>
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
        <footer className="flex flex-wrap items-center justify-between gap-2 px-4 pb-6 text-xs text-[#5c6b64] sm:px-6 lg:px-8">
          <span>Cireva · Platform sirkular</span>
          <Link href="/" className="font-semibold text-[#006948] underline-offset-4 transition-colors hover:text-[#004f35] hover:underline">Kembali ke situs Cireva</Link>
        </footer>
      </div>
    </div>
  );
}
