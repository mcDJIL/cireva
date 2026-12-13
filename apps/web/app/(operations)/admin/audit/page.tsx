import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { adminAuditQuery, listAdminAudit } from "@/lib/admin/service";
import { brandPeriods } from "@/lib/brand/period";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { AUDIT_ACTION_LABEL, AUDIT_ENTITY_LABEL } from "@/components/admin/labels";

export const metadata: Metadata = { title: "Audit Log" };

const wib = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));
const FILTERS: Array<{ label: string; entity?: "claim" | "batch" | "campaign" | "organization" }> = [
  { label: "Semua" },
  { label: "Klaim", entity: "claim" },
  { label: "Batch", entity: "batch" },
  { label: "Kampanye", entity: "campaign" },
  { label: "Organisasi", entity: "organization" },
];

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ entity?: string; cursor?: string }> }) {
  const viewer = await requireRole(["ADMIN"]);
  if (!viewer) return <AccessDenied />;
  const params = await searchParams;
  const active = FILTERS.find((filter) => filter.entity === params.entity);
  const db = await createSupabaseServerClient();
  const periods = brandPeriods();

  let cursor: { created_at: string; id: string } | undefined;
  if (params.cursor) {
    try {
      const parsed = JSON.parse(Buffer.from(params.cursor, "base64url").toString("utf8")) as { created_at?: unknown; id?: unknown };
      if (typeof parsed.created_at === "string" && typeof parsed.id === "string") cursor = { created_at: parsed.created_at, id: parsed.id };
    } catch { cursor = undefined; }
  }
  const cursorParam = cursor ? Buffer.from(JSON.stringify(cursor)).toString("base64url") : undefined;

  const page = await listAdminAudit(db, adminAuditQuery.parse({
    limit: 25, from: periods.current.from, to: periods.current.to,
    ...(active?.entity ? { entity: active.entity } : {}), ...(cursorParam ? { cursor: cursorParam } : {}),
  })).catch(() => null);
  const link = (next: string) => `/admin/audit?${new URLSearchParams({ ...(active?.entity ? { entity: active.entity } : {}), cursor: next }).toString()}`;

  return <div className="brand-home">
    <header className="grid gap-2">
      <div className="flex flex-wrap gap-2"><Badge tone="demo">Audit append-only · demo</Badge><Badge tone="neutral">Periode {periods.current.from} s/d {periods.current.to} WIB</Badge></div>
      <h1>Audit <span className="green-text">Log</span></h1>
      <p className="ui-muted max-w-2xl">Jejak peristiwa transaksi append-only: penerimaan fisik, batch, kampanye, dan perubahan status organisasi. Metadata dibatasi ke field aman; tanpa identitas konsumen, foto, atau token.</p>
    </header>

    <section className="ui-card grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1"><h2 className="text-lg">Peristiwa</h2><p className="ui-field-hint">Urut terbaru pada periode berjalan. Filter berdasarkan entitas.</p></div>
        <div className="flex flex-wrap gap-2" role="navigation" aria-label="Filter entitas audit">
          {FILTERS.map((filter) => {
            const href = filter.entity ? `/admin/audit?entity=${filter.entity}` : "/admin/audit";
            const current = active?.label === filter.label || (!active && !filter.entity);
            return <Link key={filter.label} href={href} aria-current={current ? "true" : undefined} className={`ui-button min-h-9 ${current ? "ui-button-primary" : "ui-button-secondary"}`}>{filter.label}</Link>;
          })}
        </div>
      </div>

      {page === null ? <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman atau periksa akses staf ADMIN.</p></div>
      : page.items.length === 0 ? <div className="ui-state"><p className="ui-state-title">Tidak ada audit{active ? ` ${active.label.toLowerCase()}` : ""} pada periode ini</p><p className="ui-muted">Peristiwa transaksi akan tercatat otomatis.</p></div>
      : <ol className="grid gap-2">
        {page.items.map((entry) => <li key={entry.id} className="flex flex-wrap items-start gap-3 rounded-[var(--radius-control)] border border-[var(--color-border)] p-3">
          <span className="grid size-10 flex-none place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] text-[var(--color-muted)]" aria-hidden="true"><Icon name="doc" size={16} /></span>
          <div className="grid min-w-0 flex-1 gap-0.5">
            <p className="font-heading text-sm font-bold">{AUDIT_ACTION_LABEL[entry.action] ?? entry.action}</p>
            <p className="ui-field-hint">{AUDIT_ENTITY_LABEL[entry.entity_type] ?? entry.entity_type} · #{entry.entity_id.slice(0, 8)} · {wib(entry.created_at)} WIB</p>
            {entry.old_status || entry.new_status ? <p className="ui-field-hint">Status: {entry.old_status ?? "—"} → {entry.new_status ?? "—"}</p> : null}
          </div>
          {entry.metadata.amount_rp !== undefined ? <Badge tone="demo">Rp{new Intl.NumberFormat("id-ID").format(entry.metadata.amount_rp)}</Badge>
            : entry.metadata.version !== undefined ? <Badge tone="neutral">v{entry.metadata.version}</Badge>
            : entry.metadata.active !== undefined ? <Badge tone={entry.metadata.active ? "success" : "warning"}>{entry.metadata.active ? "aktif" : "nonaktif"}</Badge>
            : null}
        </li>)}
      </ol>}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
        <p className="ui-field-hint">{page ? `${page.items.length} peristiwa pada halaman ini · append-only` : "Data tidak tersedia"}</p>
        <div className="ui-actions">
          {page?.next_cursor ? <Link className="ui-button ui-button-secondary" href={link(page.next_cursor)}>Berikutnya</Link> : null}
          {cursor ? <Link className="ui-button ui-button-ghost" href={active?.entity ? `/admin/audit?entity=${active.entity}` : "/admin/audit"}>Kembali ke awal</Link> : null}
        </div>
      </div>
      <p className="ui-field-hint flex items-start gap-2"><Icon name="shield" size={15} className="mt-0.5 flex-none text-[var(--color-brand)]" /> Audit bersifat append-only; tidak ada penghapusan atau pengubahan catatan dari aplikasi.</p>
    </section>
  </div>;
}

export const instant = false;