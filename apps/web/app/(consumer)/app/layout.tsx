import type { ReactNode } from "react";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";

export default async function ConsumerLayout({ children }: { children: ReactNode }) {
  const viewer = await requireRole(["CONSUMER"]);
  if (!viewer) return <AccessDenied />;
  return <>{children}</>;
}

export const instant = false;
