import type { ReactNode } from "react";
import { DashboardShell } from "@/components/shell/dashboard-shell";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const viewer = await requireRole(["REVIEWER", "ADMIN"]);
  if (!viewer) return <AccessDenied />;
  return <DashboardShell workspace="admin" viewer={viewer}>{children}</DashboardShell>;
}

export const instant = false;
