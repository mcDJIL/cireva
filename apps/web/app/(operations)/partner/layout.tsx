import type { ReactNode } from "react";
import { PartnerShell } from "@/components/partner/partner-shell";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";

export default async function PartnerLayout({ children }: { children: ReactNode }) {
  const viewer = await requireRole(["PARTNER"]);
  if (!viewer) return <AccessDenied />;
  return <PartnerShell viewer={viewer}>{children}</PartnerShell>;
}

export const instant = false;
