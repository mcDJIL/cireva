import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { adminPageQuery, listAdminOrganizations } from "@/lib/admin/service";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { OrgStatusToggle } from "@/components/admin/org-status-toggle";

export const metadata: Metadata = { title: "Organisasi" };

const wib = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date(value));

export default async function OrganizationsPage({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
  const viewer = await requireRole(["ADMIN"]);
  if (!viewer) return <AccessDenied />;
  const params = await searchParams;
  const db = await createSupabaseServerClient();

  let cursor: { created_at: string; id: string } | undefined;
  if (params.cursor) {
    try {
      const parsed = JSON.parse(Buffer.from(params.cursor, "base64url").toString("utf8")) as { created_at?: unknown; id?: unknown };
      if (typeof parsed.created_at === "string" && typeof parsed.id === "string") cursor = { created_at: parsed.created_at, id: parsed.id };
    } catch { cursor = undefined; }
  }
  const cursorParam = cursor ? Buffer.from(JSON.stringify(cursor)).toString("base64url") : undefined;

  const [page, all] = await Promise.all([
    listAdminOrganizations(db, adminPageQuery.parse({ limit: 20, ...(cursorParam ? { cursor: cursorParam } : {}) })).catch(() => null),
    listAdminOrganizations(db, adminPageQuery.parse({ limit: 100 })).catch(() => null),
  ]);
  const rows = all?.items ?? [];
  const brands = rows.filter((row) => row.type === "BRAND").length;
  const partners = rows.filter((row) => row.type === "PARTNER").length;
  const active = rows.filter((row) => row.active).length;

  return <div className="brand-home">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="grid max-w-2xl gap-2">
        <div className="flex flex-wrap gap-2"><Badge tone="demo">Direktori organisasi · data demo</Badge><Badge tone="neutral">Aktif/nonaktif diaudit</Badge></div>
        <h1>Organisasi <span className="green-text">Brand & Mitra</span></h1>
        <p className="ui-muted">Kelola status aktif organisasi brand dan mitra PARTNER. Menonaktifkan organisasi menghentikan akses katalog, titik, dan klaim baru; ledger, poin, dan insentif tidak diubah.</p>
      </div>
      <div className="ui-card flex flex-wrap items-center gap-2 !py-3"><span className="size-2.5 rounded-full bg-[var(--color-brand)]" aria-hidden="true" /><p className="font-heading text-sm font-bold">{active} aktif dari {rows.length}</p></div>
    </header>

    <section className="brand-stats-3" aria-label="Ringkasan organisasi">
      <div className="ui-card metric-card grid gap-3"><div className="flex items-start justify-between gap-2"><p className="font-heading text-sm font-bold">Brand</p><Badge tone="success">BRAND</Badge></div><p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{brands}</p><p className="ui-field-hint">Organisasi brand aktif/nonaktif</p><span className="metric-strip metric-strip-brand" aria-hidden="true" /></div>
      <div className="ui-card metric-card grid gap-3"><div className="flex items-start justify-between gap-2"><p className="font-heading text-sm font-bold">Mitra PARTNER</p><Badge tone="success">PARTNER</Badge></div><p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{partners}</p><p className="ui-field-hint">Pengumpulan & pengolahan</p><span className="metric-strip metric-strip-mix" aria-hidden="true" /></div>
      <div className="ui-card metric-card grid gap-3"><div className="flex items-start justify-between gap-2"><p className="font-heading text-sm font-bold">Aktif</p><Badge tone="neutral">STATUS</Badge></div><p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{active}</p><p className="ui-field-hint">{rows.length - active} nonaktif</p><span className="metric-strip metric-strip-gold" aria-hidden="true" /></div>
    </section>

    <section className="ui-card grid gap-4">
      <div className="grid gap-1"><h2 className="text-lg">Daftar Organisasi</h2><p className="ui-field-hint">Anggota, titik setoran, produk, dan batch terkait. Ubah status dengan konfirmasi; perubahan tercatat di audit.</p></div>
      {page === null ? <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman atau periksa akses staf ADMIN.</p></div>
      : page.items.length === 0 ? <div className="ui-state"><p className="ui-state-title">Belum ada organisasi</p><p className="ui-muted">Organisasi diprovisi lewat seed/admin tepercaya.</p></div>
      : <ul className="grid gap-3">
        {page.items.map((org) => <li key={org.org_id} className="grid gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-success-bg)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="box" size={16} /></span>
              <div className="grid gap-0.5">
                <p className="font-heading text-sm font-bold">{org.name}</p>
                <p className="ui-field-hint">#{org.org_id.slice(0, 8)} · dibuat {wib(org.created_at)} WIB</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">{org.type === "BRAND" ? "Brand" : "Mitra PARTNER"}</Badge>
              <Badge tone={org.active ? "success" : "warning"}>{org.active ? "Aktif" : "Nonaktif"}</Badge>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: "Anggota", value: org.member_count },
              { label: "Titik setor", value: org.point_count },
              { label: "Produk", value: org.product_count },
              { label: "Batch", value: org.batch_count },
            ].map((stat) => <div key={stat.label} className="rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] p-2 text-center">
              <p className="font-heading text-sm font-bold tabular-nums">{stat.value}</p>
              <p className="ui-field-hint">{stat.label}</p>
            </div>)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="ui-field-hint">Status aktif memengaruhi akses katalog/titik/klaim baru; bukan penghapusan data.</p>
            <OrgStatusToggle orgId={org.org_id} orgName={org.name} active={org.active} />
          </div>
        </li>)}
      </ul>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
        <p className="ui-field-hint">{page ? `${page.items.length} organisasi pada halaman ini` : "Data tidak tersedia"}</p>
        <div className="ui-actions">
          {page?.next_cursor ? <Link className="ui-button ui-button-secondary" href={`/admin/organizations?cursor=${page.next_cursor}`}>Berikutnya</Link> : null}
          {cursor ? <Link className="ui-button ui-button-ghost" href="/admin/organizations">Kembali ke awal</Link> : null}
        </div>
      </div>
      <p className="ui-field-hint flex items-start gap-2"><Icon name="shield" size={15} className="mt-0.5 flex-none text-[var(--color-brand)]" /> Satu-satunya aksi tulis di konsol ini. Tidak ada alokasi reward atau perubahan ledger/poin; setiap perubahan tercatat append-only dengan Idempotency-Key.</p>
    </section>
  </div>;
}

export const instant = false;