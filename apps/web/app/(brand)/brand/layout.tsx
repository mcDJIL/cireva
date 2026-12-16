import type { ReactNode } from "react";
import { BrandShell } from "@/components/brand/brand-shell";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";

export default async function BrandLayout({ children }: { children: ReactNode }) {
  const viewer = await requireRole(["BRAND"]);
  if (!viewer) return <AccessDenied />;
  return <BrandShell viewer={viewer}>{children}</BrandShell>;
}

export const instant = false;
