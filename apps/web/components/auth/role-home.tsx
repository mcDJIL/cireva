import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

type RoleHomeProps = {
  viewerName: string;
  viewerEmail: string | null;
  eyebrow: string;
  title: string;
  description: string;
  children?: ReactNode;
};

export function RoleHome({
  viewerName,
  viewerEmail,
  eyebrow,
  title,
  description,
  children,
}: RoleHomeProps) {
  return (
    <div className="role-home">
      <header className="role-home-header">
        <div>
          <p>{eyebrow}</p>
          <h1>
            Halo, {viewerName}
          </h1>
          {viewerEmail ? <p>{viewerEmail}</p> : null}
        </div>
      </header>

      <Card>
        <h2>{title}</h2>
        <p className="role-home-description">{description}</p>
        {children ? <div className="mt-4">{children}</div> : null}
      </Card>

      <p className="role-home-note">
        Antarmuka sedang disiapkan. Halaman ini belum menampilkan data transaksi atau metrik.
      </p>
    </div>
  );
}
