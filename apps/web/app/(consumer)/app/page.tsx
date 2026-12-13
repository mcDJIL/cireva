import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listClaims } from "@/lib/claims/service";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import { PhoneArt } from "@/components/public/art";

export const metadata: Metadata = {
  title: "Beranda Konsumen",
};

const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));

export default async function ConsumerHomePage() {
  const viewer = await requireRole(["CONSUMER"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const recent = await listClaims(db, viewer.userId, { limit: 5 }).catch(() => ({ items: [], next_cursor: null }));
  const running = recent.items.filter((claim) => ["SCANNED", "AWAITING_CONFIRMATION", "REVIEW_REQUIRED", "READY_FOR_DROPOFF"].includes(claim.status)).length;
  const finished = recent.items.filter((claim) => ["COLLECTED", "IN_TRANSIT", "RECEIVED_BY_PROCESSOR", "PROCESSING_COMPLETED", "RECOVERED"].includes(claim.status)).length;

  return <div className="role-home">
    <section className="ui-card grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
      <div className="grid gap-2">
        <h1>Halo, {viewer.displayName} 🌱</h1>
        <p className="ui-muted">Selamat datang kembali. Pantau kontribusi daur ulang Anda dan ikuti alur verifikasi demo.</p>
      </div>
      <span className="grid size-12 place-items-center rounded-full bg-[var(--color-success-bg)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="leaf" size={22} /></span>
    </section>

    <div className="grid gap-4 sm:grid-cols-2">
      <div className="ui-card grid gap-1">
        <p className="ui-field-hint tracking-wide uppercase">Klaim berjalan</p>
        <p className="ui-metric-value !my-0">{running}</p>
        <p className="ui-field-hint">dari {recent.items.length} klaim terakhir · menunggu aksi atau verifikasi</p>
      </div>
      <div className="ui-card grid gap-1">
        <p className="ui-field-hint tracking-wide uppercase">Telah diterima mitra</p>
        <p className="ui-metric-value !my-0">{finished}</p>
        <p className="ui-field-hint">poin final tercatat di ledger demo setelah verifikasi fisik</p>
      </div>
    </div>

    <section className="hero-deep grid gap-6 rounded-[var(--radius-card)] p-6 sm:p-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
      <div className="grid gap-4">
        <span className="ui-badge ui-tone-demo w-fit">Alur demo · insentif simulasi</span>
        <h2 className="h-section text-[var(--color-on-dark)]">Pindai Kemasan Kosong</h2>
        <p className="max-w-lg text-[var(--color-muted-on-dark)]">Ambil foto wadah skincare atau botol kosmetik; AI menyarankan kandidat produk, lalu tunjukkan QR ke petugas titik mitra untuk verifikasi fisik.</p>
      </div>
      <div className="grid gap-4">
        <PhoneArt />
        <Link href="/app/scan" className="ui-button ui-button-accent w-full"><Icon name="scan" size={16} /> Mulai Pindai Kemasan <Icon name="arrow" size={16} /></Link>
      </div>
    </section>

    <section className="ui-card grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base">Aktivitas terakhir</h2>
        <Link href="/app/history" className="ui-link text-sm">Lihat semua →</Link>
      </div>
      {recent.items.length === 0 ? <p className="ui-muted text-sm">Belum ada klaim. Mulai dari pindaian pertama Anda.</p>
        : <ul className="grid gap-2">
          {recent.items.map((claim) => <li key={claim.id}>
            <Link href={`/app/scan/${claim.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 text-sm hover:border-[var(--color-brand)]">
              <span className="font-heading font-semibold">#{claim.id.slice(0, 8)}</span>
              <span className="ui-field-hint">{dateLabel(claim.created_at)} WIB</span>
              <StatusChip status={claim.status} />
            </Link>
          </li>)}
        </ul>}
    </section>
  </div>;
}

export const instant = false;
