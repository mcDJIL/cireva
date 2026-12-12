import type { ReactNode } from "react";
import { DashboardShell } from "@/components/shell/dashboard-shell";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";

export default async function ConsumerLayout({ children }: { children: ReactNode }) {
  const viewer = await requireRole(["CONSUMER"]);
  if (!viewer) return <AccessDenied />;
  return <DashboardShell workspace="consumer" viewer={viewer}>{children}</DashboardShell>;
}

export const instant = false;
