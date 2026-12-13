import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { Badge } from "@/components/ui/card";
import { VerifyWorkbench } from "@/components/partner/verify-workbench";

export const metadata: Metadata = { title: "Verifikasi QR" };

export default async function VerifyPage() {
  const viewer = await requireRole(["PARTNER"]);
  if (!viewer) return <AccessDenied />;

  return <div className="brand-home">
    <header className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Badge tone="demo">Verifikasi fisik · data demo</Badge>
        <Badge tone="neutral">Satu klaim satu item</Badge>
      </div>
      <h1>Verifikasi & <span className="green-text">Penerimaan Setoran</span></h1>
      <p className="ui-muted max-w-2xl">Buka QR konsumen, periksa kemasan, timbang gram aktual, lalu terima atau tolak. Poin final, lima catatan ledger, dan komitmen anggaran ditulis atomik server setelah Anda mengonfirmasi.</p>
    </header>
    <VerifyWorkbench />
  </div>;
}

export const instant = false;