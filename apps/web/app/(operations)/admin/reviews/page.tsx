import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listReviews } from "@/lib/claims/recognition";
import { reviewListSchema } from "@/lib/claims/recognition-validation";
import { Badge } from "@/components/ui/card";
import { ReviewWorkbench } from "@/components/admin/review-workbench";

export const metadata: Metadata = { title: "Manual Review AI" };

export default async function ReviewsPage() {
  const viewer = await requireRole(["ADMIN"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const [queue, catalog] = await Promise.all([
    listReviews(db, reviewListSchema.parse({ limit: 50 })).catch(() => null),
    db.from("catalog_products").select("id,sku,name,material_category").limit(101).then((result) => result.data ?? []).then((rows) => rows, () => []),
  ]);
  const items = queue?.items ?? [];

  return <div className="brand-home">
    <header className="grid gap-2">
      <div className="flex flex-wrap gap-2"><Badge tone="demo">Tinjauan AI · data demo</Badge><Badge tone="neutral">{items.length} dalam antrean</Badge></div>
      <h1>Tinjauan Manual <span className="green-text">AI</span></h1>
      <p className="ui-muted max-w-2xl">Kandidat dengan keyakinan rendah, objek tidak dikenal, atau foto manual dialihkan ke tinjauan. Setujui ke produk katalog aktif untuk mengantar ke konfirmasi konsumen, atau tolak. Persetujuan tidak memberi poin atau QR.</p>
    </header>
    {queue === null ? <div className="ui-card"><div className="ui-state" role="alert"><p className="ui-state-title">Antrean tidak dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman atau periksa akses staf ADMIN.</p></div></div>
      : <ReviewWorkbench queue={items.map((item) => ({ id: item.id, point_id: item.point_id, version: item.version, created_at: item.created_at, evidence: item.evidence }))} catalog={catalog.map((product) => ({ id: product.id, sku: product.sku, name: product.name, material_category: product.material_category }))} />}
  </div>;
}

export const instant = false;