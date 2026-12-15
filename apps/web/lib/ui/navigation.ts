import type { AppRole } from "../auth/session.ts";

export type Workspace = "consumer" | "brand" | "partner" | "admin";
export type NavItem = { href: string; label: string; icon?: "consumer-home" | "consumer-scan" | "consumer-history" | "consumer-profile" | "dashboard-home" | "brand-circulation" | "brand-ledger" | "partner-verify" | "partner-batch" | "partner-processing" | "partner-history" | "partner-insentif" | "partner-profile" | "admin-review" | "admin-applications" | "admin-claims" | "admin-users" | "admin-orgs" | "admin-audit" | "admin-profile"; exact?: boolean };
export const WORKSPACES: Record<Workspace, { label: string; href: string; roles: AppRole[] }> = {
  consumer: { label: "Ruang konsumen", href: "/app", roles: ["CONSUMER"] },
  brand: { label: "Portal brand", href: "/brand", roles: ["BRAND"] },
  partner: { label: "Portal mitra", href: "/partner", roles: ["PARTNER"] },
  admin: { label: "Operasional internal", href: "/admin", roles: ["ADMIN"] },
};
// Enable future destinations only when their UI routes have been implemented.
export function workspaceNavigation(workspace: Workspace): NavItem[] {
  if (workspace === "consumer") {
    return [
      { href: "/app", label: "Beranda", icon: "consumer-home", exact: true },
      { href: "/app/scan", label: "Pindai", icon: "consumer-scan" },
      { href: "/app/rewards", label: "Hadiah", icon: "consumer-history" },
      { href: "/app/history", label: "Riwayat", icon: "consumer-history" },
      { href: "/app/profile", label: "Profil", icon: "consumer-profile" },
    ];
  }
  if (workspace === "brand") {
    return [
      { href: "/brand", label: "Beranda", icon: "dashboard-home", exact: true },
      { href: "/brand/circulation", label: "Sirkulasi Kemasan", icon: "brand-circulation" },
      { href: "/brand/ledger", label: "Alokasi & Dividen", icon: "brand-ledger" },
    ];
  }
  if (workspace === "partner") {
    return [
      { href: "/partner", label: "Beranda", icon: "dashboard-home", exact: true },
      { href: "/partner/verify", label: "Verifikasi QR", icon: "partner-verify" },
      { href: "/partner/batches", label: "Batch Kemasan", icon: "partner-batch" },
      { href: "/partner/processing", label: "Pengolahan & Recovery", icon: "partner-processing" },
      { href: "/partner/history", label: "Riwayat", icon: "partner-history" },
      { href: "/partner/insentif", label: "Alokasi Insentif", icon: "partner-insentif" },
      { href: "/partner/profile", label: "Profil", icon: "partner-profile" },
    ];
  }
  return adminNavigation();
}
export function adminNavigation(): NavItem[] {
  return [
    { href: "/admin", label: "Beranda", icon: "dashboard-home", exact: true },
    { href: "/admin/reviews", label: "Manual Review AI", icon: "admin-review" },
    { href: "/admin/applications", label: "Pengajuan Kemitraan", icon: "admin-applications" },
    { href: "/admin/claims", label: "Monitoring Klaim", icon: "admin-claims" },
    { href: "/admin/users", label: "Pengguna", icon: "admin-users" },
    { href: "/admin/organizations", label: "Organisasi", icon: "admin-orgs" },
    { href: "/admin/audit", label: "Audit Log", icon: "admin-audit" },
    { href: "/admin/profile", label: "Profil", icon: "admin-profile" },
  ];
}
export function availableWorkspaces(roles: AppRole[]): Workspace[] {
 return (Object.keys(WORKSPACES) as Workspace[]).filter((key) => WORKSPACES[key].roles.some((role) => roles.includes(role)));
}
export function isRouteActive(pathname: string, href: string, exact = false): boolean {
  return pathname === href || (!exact && href !== "/" && pathname.startsWith(`${href}/`));
}
export const PUBLIC_NAV = [
  { href: "/", label: "Beranda" },
  { href: "/fitur", label: "Fitur Bento" },
  { href: "/cara-kerja", label: "Cara Kerja" },
  { href: "/bisnis", label: "Bisnis B2B" },
  { href: "/kalkulator", label: "Kalkulator Dampak" },
  { href: "/kemitraan", label: "Kemitraan" },
] as const;