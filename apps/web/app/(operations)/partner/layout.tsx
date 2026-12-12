import type { ReactNode } from "react";
import { DashboardShell } from "@/components/shell/dashboard-shell";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";

export default async function PartnerLayout({ children }: { children: ReactNode }) {
  const viewer = await requireRole(["PARTNER"]);
  if (!viewer) return <AccessDenied />;
  return <DashboardShell workspace="partner" viewer={viewer}>{children}</DashboardShell>;
}

export const instant = false;
