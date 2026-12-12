import type { ReactNode } from "react";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const viewer = await requireRole(["REVIEWER", "ADMIN"]);
  if (!viewer) return <AccessDenied />;
  return <>{children}</>;
}

export const instant = false;
