import type { ReactNode } from "react";
import { PublicShell } from "@/components/shell/public-shell";
import { Card } from "@/components/ui/card";

type AuthShellProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
};

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <PublicShell><div className="auth-content"><Card>
      <header className="auth-card-header"><h1>{title}</h1><p className="ui-muted">{subtitle}</p></header>
      <div className="ui-stack">{children}</div>
    </Card></div></PublicShell>
  );
}
