import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { adminClaimQuery, adminPageQuery, adminAuditQuery, listAdminAudit, listAdminClaims, listAdminOrganizations, listAdminUsers, summarizeClaims } from "@/lib/admin/service";
import { brandPeriods } from "@/lib/brand/period";
import { Badge } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import { AUDIT_ACTION_LABEL, AUDIT_ENTITY_LABEL } from "@/components/admin/labels";

export const metadata: Metadata = { title: "Operasional Internal" };

const wib = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));

function StatCard({ label, chip, tone = "neutral", value, sub, strip }: { label: string; chip: string; tone?: "neutral" | "demo" | "success" | "warning" | "danger"; value: string; sub: string; strip: string }) {
  return <div className="ui-card metric-card grid content-between gap-3">
    <div className="flex items-start justify-between gap-2"><p className="font-heading text-sm font-bold">{label}</p><Badge tone={tone}>{chip}</Badge></div>
    <p className="font-heading text-[1.75rem] leading-tight font-extrabold tabular-nums">{value}</p>
    <p className="ui-field-hint">{sub}</p>
    <span className={`metric-strip ${strip}`} aria-hidden="true" />
  </div>;
}

export default async function AdminHomePage() {
  const viewer = await requireRole(["ADMIN"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const periods = brandPeriods();

  const [reviewQueue, users, orgs, recentAudit, recentClaims] = await Promise.all([
    listAdminClaims(db, adminClaimQuery.parse({ limit: 100, status: "REVIEW_REQUIRED" })).catch(() => null),
    listAdminUsers(db, adminPageQuery.parse({ limit: 100 })).catch(() => null),
    listAdminOrganizations(db, adminPageQuery.parse({ limit: 100 })).catch(() => null),
    listAdminAudit(db, adminAuditQuery.parse({ limit: 8, from: periods.current.from, to: periods.current.to })).catch(() => null),
    listAdminClaims(db, adminClaimQuery.parse({ limit: 100 })).catch(() => null),
  ]);

  const queue = summarizeClaims(reviewQueue?.items ?? []);
  const claimSummary = summarizeClaims(recentClaims?.items ?? []);
  const activeOrgs = (orgs?.items ?? []).filter((org) => org.active).length;
  const inactiveOrgs = (orgs?.items ?? []).length - activeOrgs;

  return <div className="brand-home">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="grid max-w-2xl gap-2">
        <div className="flex flex-wrap gap-2"><Badge tone="demo">Operasional internal · data demo</Badge><Badge tone="neutral">{viewer.staffRoles.join(", ") || "ADMIN"}</Badge></div>
        <h1>Operasional Internal & <span className="green-text">Tinjauan</span></h1>
        <p className="ui-muted">Pantau antrean tinjauan manual AI, klaim, pengguna, organisasi, dan jejak audit. Persetujuan manual hanya mengantar ke konfirmasi konsumen — tidak memberi poin atau QR.</p>
      </div>
      <div className="ui-card flex flex-wrap items-center gap-2 !py-3"><span className="size-2.5 rounded-full bg-[var(--color-brand)]" aria-hidden="true" /><p className="font-heading text-sm font-bold">Antrean tinjauan: {queue.total}</p></div>
    </header>

    <section className="brand-stats" aria-label="Ringkasan operasional">
      <StatCard label="Perlu Tinjauan AI" chip="REVIEW" tone={queue.total > 0 ? "warning" : "success"} value={`${queue.total} klaim`} sub="Keyakinan rendah / objek tidak dikenal / foto manual" strip="metric-strip-gold" />
      <StatCard label="Menunggu Konfirmasi" chip="KONFIRMASI" value={`${claimSummary.ready} klaim`} sub="Siap setor setelah konsumen membuat QR" strip="metric-strip-mix" />
      <StatCard label="Pengguna Terdaftar" chip="PENGGUNA" value={`${users?.items.length ?? 0} akun`} sub="Termasuk brand, mitra, dan konsumen" strip="metric-strip-brand" />
      <StatCard label="Organisasi" chip="ORGANISASI" tone={inactiveOrgs > 0 ? "warning" : "success"} value={`${activeOrgs} aktif`} sub={`${inactiveOrgs} nonaktif · brand & mitra PARTNER`} strip="metric-strip-brand" />
    </section>

    <div className="brand-columns">
      <section className="ui-card grid gap-4" aria-label="Jejak audit terbaru">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <h2 className="text-lg">Jejak Audit Terbaru</h2>
            <p className="ui-field-hint">Peristiwa append-only pada periode berjalan. Tanpa identitas konsumen atau token.</p>
          </div>
          <Link href="/admin/audit" className="ui-button ui-button-secondary min-h-9"><Icon name="doc" size={15} /> Audit Log</Link>
        </div>
        {recentAudit === null ? <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman atau periksa akses staf ADMIN.</p></div>
        : recentAudit.items.length === 0 ? <div className="ui-state"><p className="ui-state-title">Belum ada audit</p><p className="ui-muted">Peristiwa penerimaan, batch, dan kampanye akan tercatat di sini.</p></div>
        : <ul className="grid gap-2">
          {recentAudit.items.map((entry) => <li key={entry.id} className="flex flex-wrap items-center gap-3 rounded-[var(--radius-control)] border border-[var(--color-border)] p-3">
            <span className="grid size-10 flex-none place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] text-[var(--color-muted)]" aria-hidden="true"><Icon name="doc" size={16} /></span>
            <div className="grid min-w-0 flex-1 gap-0.5">
              <p className="font-heading text-sm font-bold">{AUDIT_ACTION_LABEL[entry.action] ?? entry.action}</p>
              <p className="ui-field-hint">{AUDIT_ENTITY_LABEL[entry.entity_type] ?? entry.entity_type} · #{entry.entity_id.slice(0, 8)} · {wib(entry.created_at)} WIB</p>
            </div>
            {entry.new_status ? <Badge tone="neutral">{entry.new_status}</Badge> : null}
          </li>)}
        </ul>}
      </section>

      <section className="ui-card grid content-start gap-4" aria-label="Antrean tinjauan dan klaim">
        <div className="grid gap-1">
          <h2 className="text-lg">Antrean & Klaim</h2>
          <p className="ui-field-hint">Klaim yang menunggu keputusan manual atau sedang berjalan.</p>
        </div>
        {(reviewQueue?.items ?? []).length === 0 ? <div className="ui-state"><p className="ui-state-title">Antrean tinjauan kosong</p><p className="ui-muted">Tidak ada klaim yang menunggu keputusan manual saat ini.</p></div>
        : <ul className="grid gap-2">
          {(reviewQueue?.items ?? []).slice(0, 4).map((row) => <li key={row.claim_id} className="flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] p-3">
            <div className="grid min-w-0 flex-1 gap-0.5">
              <p className="font-heading text-sm font-bold">#{row.claim_id.slice(0, 8)}</p>
              <p className="ui-field-hint">{row.product_name ?? "Produk belum pasti"} · {row.point_name ?? "Titik"} · {wib(row.created_at)} WIB</p>
            </div>
            <StatusChip status={row.status} />
          </li>)}
        </ul>}
        <div className="ui-actions">
          <Link href="/admin/reviews" className="ui-button ui-button-primary flex-1"><Icon name="eye" size={15} /> Tinjau Manual AI</Link>
          <Link href="/admin/claims" className="ui-button ui-button-secondary flex-1"><Icon name="scan" size={15} /> Monitoring Klaim</Link>
        </div>
        <p className="ui-field-hint">Periode ringkasan mengikuti bulan berjalan WIB ({periods.current.from} s/d {periods.current.to}). Angka dari data nyata, bukan sampel.</p>
      </section>
    </div>
  </div>;
}

export const instant = false;