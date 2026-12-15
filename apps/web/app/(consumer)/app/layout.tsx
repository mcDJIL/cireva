import type { ReactNode } from "react";
import { ConsumerShell } from "@/components/consumer/consumer-shell";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";

export default async function ConsumerLayout({ children }: { children: ReactNode }) {
  const viewer = await requireRole(["CONSUMER"]);
  if (!viewer) return <AccessDenied />;
  return <ConsumerShell viewer={viewer}>{children}</ConsumerShell>;
}

export const instant = false;
