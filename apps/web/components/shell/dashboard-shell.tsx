import Link from "next/link";
import type { ReactNode } from "react";
import type { Viewer } from "@/lib/auth/session";
import { WORKSPACES, workspaceNavigation, availableWorkspaces, type Workspace } from "@/lib/ui/navigation";
import { Badge } from "@/components/ui/card";
import { LogoutButton } from "@/components/auth/logout-button";
import { Brand } from "./brand";
import { Navigation } from "./navigation";
import { MobileNavigation } from "./mobile-navigation";

type ShellViewer = Pick<Viewer, "displayName" | "roles">;
function Sidebar({ workspace, viewer }: { workspace: Workspace; viewer: ShellViewer }) {
 const others = availableWorkspaces(viewer.roles).filter((key) => key !== workspace);
 return <div className="sidebar-content on-dark">
  <div className="sidebar-brand"><Brand href={WORKSPACES[workspace].href} /><Badge>Demo</Badge></div>
  <Navigation items={workspaceNavigation(workspace)} label="Navigasi ruang kerja" className="sidebar-nav" />
  {others.length ? <div className="sidebar-workspaces"><p>Ruang kerja lainnya</p><Navigation items={others.map((key) => ({ href: WORKSPACES[key].href, label: WORKSPACES[key].label }))} label="Pindah ruang kerja" className="sidebar-nav" /></div> : null}
  <div className="sidebar-bottom"><Navigation items={[{ href: "/", label: "Situs Cireva" }]} label="Kembali ke situs" className="sidebar-nav" /><LogoutButton variant="ghost" icon /></div>
 </div>;
}
export function DashboardShell({ workspace, viewer, children }: { workspace: Workspace; viewer: ShellViewer; children: ReactNode }) {
 return <div className={`dashboard-shell dashboard-${workspace}`}>
  <a href="#main-content" className="skip-link">Lewati ke konten</a>
  <aside className="dashboard-sidebar" aria-label="Sidebar"><Sidebar workspace={workspace} viewer={viewer} /></aside>
  <div className="dashboard-workspace">
   <header className="dashboard-topbar">
    <MobileNavigation title={WORKSPACES[workspace].label}><Sidebar workspace={workspace} viewer={viewer} /></MobileNavigation>
    <p className="topbar-title">{WORKSPACES[workspace].label}<small>Insentif simulasi · pemulihan dicatat terpisah</small></p>
    <div className="topbar-account"><span className="account-avatar" aria-hidden="true">{Array.from(viewer.displayName.trim())[0]?.toLocaleUpperCase("id-ID") || "C"}</span><span className="account-name">{viewer.displayName}</span></div>
   </header>
   <main id="main-content" tabIndex={-1} className="dashboard-main">{children}</main>
   <footer className="dashboard-footer"><span>Cireva · Demo</span><Link href="/" className="ui-link">Kembali ke situs Cireva</Link></footer>
  </div>
 </div>;
}
