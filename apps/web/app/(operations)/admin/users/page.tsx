import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { adminPageQuery, listAdminUsers } from "@/lib/admin/service";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";

export const metadata: Metadata = { title: "Pengguna" };

const wib = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date(value));

function roleOf(row: { roles: string[]; staff_count: number }): { label: string; tone: "success" | "neutral" | "warning" } {
  if (row.staff_count > 0) return { label: "ADMIN", tone: "warning" };
  if (row.roles.includes("BRAND")) return { label: "BRAND", tone: "success" };
  if (row.roles.includes("PARTNER")) return { label: "PARTNER", tone: "success" };
  return { label: "CONSUMER", tone: "neutral" };
}

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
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
    listAdminUsers(db, adminPageQuery.parse({ limit: 20, ...(cursorParam ? { cursor: cursorParam } : {}) })).catch(() => null),
    listAdminUsers(db, adminPageQuery.parse({ limit: 100 })).catch(() => null),
  ]);
  const rows = all?.items ?? [];
  const counts = { admin: rows.filter((row) => row.staff_count > 0).length, brand: rows.filter((row) => row.staff_count === 0 && row.roles.includes("BRAND")).length, partner: rows.filter((row) => row.staff_count === 0 && row.roles.includes("PARTNER")).length, consumer: rows.filter((row) => row.staff_count === 0 && row.roles.length === 0).length };

  return <div className="brand-home">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="grid max-w-2xl gap-2">
        <div className="flex flex-wrap gap-2"><Badge tone="demo">Direktori akun · data demo</Badge><Badge tone="neutral">Peran tidak dapat diubah di sini</Badge></div>
        <h1>Pengguna & <span className="green-text">Peran</span></h1>
        <p className="ui-muted">Direktori akun dengan peran turunan dari membership organisasi dan staf. Peran istimewa diprovisi lewat tooling tepercaya, bukan dari konsol ini.</p>
      </div>
      <div className="ui-card flex flex-wrap items-center gap-2 !py-3"><span className="size-2.5 rounded-full bg-[var(--color-brand)]" aria-hidden="true" /><p className="font-heading text-sm font-bold">{rows.length} akun terbaca</p></div>
    </header>

    <section className="brand-stats" aria-label="Ringkasan pengguna">
      {[
        { label: "Admin", value: counts.admin, chip: "STAF" },
        { label: "Brand", value: counts.brand, chip: "BRAND" },
        { label: "Mitra", value: counts.partner, chip: "PARTNER" },
        { label: "Konsumen", value: counts.consumer, chip: "CONSUMER" },
      ].map((card) => <div key={card.label} className="ui-card metric-card grid content-between gap-3">
        <div className="flex items-start justify-between gap-2"><p className="font-heading text-sm font-bold">{card.label}</p><Badge tone="neutral">{card.chip}</Badge></div>
        <p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{card.value}</p>
        <p className="ui-field-hint">Dari 100 akun terbaru</p>
        <span className="metric-strip metric-strip-brand" aria-hidden="true" />
      </div>)}
    </section>

    <section className="ui-card grid gap-4">
      <div className="grid gap-1"><h2 className="text-lg">Direktori Akun</h2><p className="ui-field-hint">Nama, kota, peran turunan, dan organisasi. Tanpa email, kata sandi, atau rekening.</p></div>
      {page === null ? <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman atau periksa akses staf ADMIN.</p></div>
      : page.items.length === 0 ? <div className="ui-state"><p className="ui-state-title">Belum ada pengguna</p><p className="ui-muted">Akun muncul setelah registrasi atau provisi demo.</p></div>
      : <div className="ui-table-region">
        <table className="ui-table">
          <caption>Direktori pengguna dan peran</caption>
          <thead><tr><th scope="col">Nama</th><th scope="col">Peran</th><th scope="col">Organisasi</th><th scope="col">Bergabung</th></tr></thead>
          <tbody>{page.items.map((row) => {
            const role = roleOf(row);
            return <tr key={row.user_id}>
              <td><span className="font-heading font-semibold">{row.display_name}</span><span className="ui-field-hint block">{row.city ?? "Tanpa kota"} · #{row.user_id.slice(0, 8)}</span></td>
              <td><Badge tone={role.tone}>{role.label}</Badge></td>
              <td><span className="ui-field-hint">{row.org_names.length > 0 ? row.org_names.join(", ") : "—"}</span></td>
              <td><span className="ui-field-hint">{wib(row.created_at)} WIB</span></td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
        <p className="ui-field-hint">{page ? `${page.items.length} akun pada halaman ini` : "Data tidak tersedia"}</p>
        <div className="ui-actions">
          {page?.next_cursor ? <Link className="ui-button ui-button-secondary" href={`/admin/users?cursor=${page.next_cursor}`}>Berikutnya</Link> : null}
          {cursor ? <Link className="ui-button ui-button-ghost" href="/admin/users">Kembali ke awal</Link> : null}
        </div>
      </div>
      <p className="ui-field-hint flex items-start gap-2"><Icon name="lock" size={15} className="mt-0.5 flex-none text-[var(--color-brand)]" /> Konsol ini hanya membaca. Penambahan peran/organisasi tetap lewat seed/admin tepercaya agar tidak ada eskalasi hak dari UI.</p>
    </section>
  </div>;
}

export const instant = false;