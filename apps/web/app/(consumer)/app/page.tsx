import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listClaims } from "@/lib/claims/service";
import { getWalletSummary } from "@/lib/wallet/service";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import { Badge } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Beranda Konsumen",
};

const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));
const rupiah = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);

export default async function ConsumerHomePage() {
  const viewer = await requireRole(["CONSUMER"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const [wallet, recent] = await Promise.all([
    getWalletSummary(db, viewer.userId).catch(() => null),
    listClaims(db, viewer.userId, { limit: 5 }).catch(() => ({ items: [], next_cursor: null })),
  ]);

  const collected = recent.items.filter((claim) => ["COLLECTED", "IN_TRANSIT", "RECEIVED_BY_PROCESSOR", "PROCESSING_COMPLETED", "RECOVERED", "NOT_RECOVERED"].includes(claim.status)).length;
  const running = recent.items.length - collected;

  return <div className="consumer-home">
    <section className="consumer-hero">
      <div className="grid max-w-2xl gap-3">
        <h1 className="text-[clamp(1.5rem,3vw,2rem)] tracking-[-.03em] text-[var(--color-on-dark)]">Halo, {viewer.displayName} 🌱</h1>
        <p className="text-[var(--color-muted-on-dark)]">Selamat datang kembali. Pantau kontribusi daur ulang Anda dan tukarkan poin hasil verifikasi fisik di portal insentif demo.</p>
      </div>
      <span className="hidden size-28 place-items-center rounded-full bg-[#10b98126] text-[#85f8c4] lg:grid" aria-hidden="true"><Icon name="leaf" size={52} /></span>
    </section>

    <section className="consumer-grid" aria-label="Ringkasan dompet">
      <div className="consumer-balance">
        <p className="text-xs font-semibold tracking-[.12em] text-[var(--color-muted)] uppercase">Total Saldo Poin</p>
        <p className="font-heading text-[2.5rem] leading-none font-extrabold tabular-nums" aria-busy={!wallet}>
          {wallet ? `${new Intl.NumberFormat("id-ID").format(wallet.final_points)} poin` : <span className="ui-skeleton !my-0 !w-40" aria-hidden="true" />}
        </p>
        {wallet ? <p className="ui-field-hint">{wallet.final_points > 0 ? `Setara ${rupiah(wallet.program_cost_rp)} alokasi program (simulasi)` : "Poin final muncul setelah mitra memverifikasi setoran fisik"}</p>
          : <p role="status" className="sr-only">Memuat saldo dompet</p>}
        {wallet ? <p className="ui-field-hint">Estimasi tertunda: {new Intl.NumberFormat("id-ID").format(wallet.pending_points)} poin · belum bisa ditukar</p> : null}
        <div className="ui-actions">
          <Link href="/app/history" className="ui-button ui-button-primary">Lihat Riwayat <Icon name="arrow" size={16} /></Link>
          <Badge tone="demo">Insentif simulasi</Badge>
        </div>
      </div>
      <div className="ui-card grid content-start gap-1">
        <p className="text-xs font-semibold tracking-[.12em] text-[var(--color-muted)] uppercase">Kemasan diterima</p>
        <p className="font-heading text-3xl font-bold tabular-nums">{collected}</p>
        <p className="ui-field-hint">dari {recent.items.length} klaim terakhir · status mengikuti verifikasi mitra</p>
      </div>
      <div className="ui-card grid content-start gap-1">
        <p className="text-xs font-semibold tracking-[.12em] text-[var(--color-muted)] uppercase">Sedang berjalan</p>
        <p className="font-heading text-3xl font-bold tabular-nums">{running}</p>
        <p className="ui-field-hint">menunggu konfirmasi, tinjauan, atau setoran fisik</p>
      </div>
      <div className="ui-card grid content-start gap-1">
        <p className="text-xs font-semibold tracking-[.12em] text-[var(--color-muted)] uppercase">Status akun</p>
        <p className="font-heading text-3xl font-bold">Aktif</p>
        <p className="ui-field-hint">{viewer.city ? `${viewer.city} · ` : ""}akun konsumen demo</p>
      </div>
    </section>

    <section className="hero-deep grid gap-6 rounded-[var(--radius-card)] p-6 sm:p-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
      <div className="grid gap-4">
        <span className="ui-badge ui-tone-demo w-fit">Alur demo · poin final setelah verifikasi fisik</span>
        <h2 className="h-section text-[var(--color-on-dark)]">Pindai Kemasan Kosmetik Kosong</h2>
        <p className="max-w-lg text-[var(--color-muted-on-dark)]">Ambil foto wadah skincare atau botol kosmetik; AI menyarankan kandidat produk, lalu tunjukkan QR ke petugas titik mitra untuk verifikasi fisik dan pencatatan poin final.</p>
      </div>
      <div className="grid gap-4">
        <Link href="/app/scan" className="ui-button ui-button-accent min-h-14 w-full text-base"><Icon name="scan" size={18} /> Mulai Pindai Kemasan <Icon name="arrow" size={18} /></Link>
        <p className="ui-field-hint text-[var(--color-muted-on-dark)]">Mendukung botol kaca, akrilik, HDPE, PP, dan tube aluminium sesuai katalog demo.</p>
      </div>
    </section>

    <div className="grid gap-4 lg:grid-cols-2">
      <section className="ui-card grid gap-4" aria-label="Aktivitas terakhir">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base">Aktivitas Terakhir</h2>
          <Link href="/app/history" className="ui-link text-sm">Lihat semua riwayat →</Link>
        </div>
        {recent.items.length === 0 ? <div className="ui-state">
          <p className="ui-state-title">Belum ada aktivitas</p>
          <p className="ui-muted">Mulai dengan memindai kemasan kosmetik pertama Anda.</p>
        </div> : <ul className="grid gap-2">
          {recent.items.map((claim) => <li key={claim.id}>
            <Link href={`/app/scan/${claim.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 text-sm hover:border-[var(--color-brand)]">
              <span className="font-heading font-semibold">#{claim.id.slice(0, 8)}</span>
              <span className="ui-field-hint">{dateLabel(claim.created_at)} WIB</span>
              <StatusChip status={claim.status} />
            </Link>
          </li>)}
        </ul>}
      </section>

      <section className="ui-card grid gap-3" aria-label="Cara poin dicatat">
        <h2 className="text-base">Bagaimana poin menjadi final</h2>
        <ol className="grid gap-3 text-sm text-[var(--color-muted)]">
          <li className="flex gap-3"><span className="grid size-7 flex-none place-items-center rounded-full bg-[var(--color-success-bg)] font-heading text-xs font-bold text-[var(--color-brand)]">1</span> Pindai kemasan dan konfirmasi kandidat produk dari katalog.</li>
          <li className="flex gap-3"><span className="grid size-7 flex-none place-items-center rounded-full bg-[var(--color-success-bg)] font-heading text-xs font-bold text-[var(--color-brand)]">2</span> Tunjukkan QR ke petugas mitra; berat ditimbang manual saat setoran.</li>
          <li className="flex gap-3"><span className="grid size-7 flex-none place-items-center rounded-full bg-[var(--color-success-bg)] font-heading text-xs font-bold text-[var(--color-brand)]">3</span> Setelah verifikasi fisik, poin final tercatat di ledger demo dan muncul di riwayat.</li>
        </ol>
        <p className="ui-field-hint">Belum ada pencairan tunai di demo ini; nilai rupiah adalah simulasi alokasi program.</p>
      </section>
    </div>
  </div>;
}

export const instant = false;
