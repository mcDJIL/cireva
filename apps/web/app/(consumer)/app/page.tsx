import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listRewards } from "@/lib/rewards/service";
import { countConsumerClaims, getWalletSummary, listConsumerMonthlyActivity, listHistoryClaims, COLLECTED_STATUSES, RUNNING_STATUSES, MATERIAL_LABELS } from "@/lib/wallet/service";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import { REWARD_CATEGORY_LABEL, type RewardCategory } from "@/components/consumer/labels";
import { EmptyState, IconTile, Panel, StatCard } from "@/components/consumer/ui";
import { ActivityLineChart } from "@/components/charts/activity-line-chart";

export const metadata: Metadata = {
  title: "Beranda Konsumen",
};

const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));
const rupiah = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const number = (value: number) => new Intl.NumberFormat("id-ID").format(value);
const materialLabel = (value: string) => MATERIAL_LABELS[value as keyof typeof MATERIAL_LABELS] ?? value;

function WelcomeArt() {
  return (
    <div className="relative hidden h-28 w-52 flex-none items-center justify-center sm:flex" aria-hidden="true">
      <span className="absolute left-10 size-24 rounded-full bg-[#85f8c440] blur-2xl" />
      <span className="absolute right-4 size-16 rounded-full bg-[#ffdcc366] blur-xl" />
      <svg viewBox="0 0 160 96" className="animate-float relative h-24 w-40 drop-shadow-[0_10px_18px_rgba(2,21,13,0.12)]">
        <path d="M22 76C26 44 46 22 82 14c6 28-2 54-28 68-12 4-22 2-32-6Z" fill="#10b981" />
        <path d="M34 70c12-22 26-36 44-46" stroke="#d1fae5" strokeWidth="3" strokeLinecap="round" fill="none" />
        <path d="M96 78c0-24 12-42 36-50 6 22 0 42-18 52-8 2-14 2-18-2Z" fill="#34d399" />
        <path d="M106 72c8-16 16-28 24-36" stroke="#ecfdf5" strokeWidth="3" strokeLinecap="round" fill="none" />
        <circle cx="116" cy="62" r="17" fill="#fbbf24" stroke="#f59e0b" strokeWidth="3" />
        <circle cx="116" cy="62" r="11" fill="#fde68a" />
        <path d="M116 54v16m-5-8h10" stroke="#b15f00" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </div>
  );
}

function ScanHeroArt() {
  return (
    <div className="relative hidden min-h-48 place-items-center overflow-hidden rounded-[1.5rem] border border-white/10 bg-[#02150dcc] p-5 sm:grid" aria-hidden="true">
      <span className="absolute inset-0 bg-[radial-gradient(18rem_12rem_at_50%_20%,#10b98133,transparent_70%)]" />
      <span className="corner tl" /><span className="corner tr" /><span className="corner bl" /><span className="corner br" />
      <div className="relative grid justify-items-center gap-3 text-center">
        <span className="grid size-20 place-items-center rounded-[1.5rem] border border-[#85f8c44d] bg-[#10b9811f] text-[#85f8c4]">
          <Icon name="scan" size={34} />
        </span>
        <div className="grid gap-1">
          <p className="font-heading text-sm font-bold text-white">Arahkan ke kemasan kosong</p>
          <p className="text-[0.6875rem] text-[#95d3ba]">AI menyarankan kandidat · petugas memverifikasi fisik</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <span className="rounded-full bg-[#10b98133] px-2.5 py-1 text-[0.625rem] font-semibold text-[#85f8c4]">Kaca</span>
          <span className="rounded-full bg-[#10b98133] px-2.5 py-1 text-[0.625rem] font-semibold text-[#85f8c4]">PET</span>
          <span className="rounded-full bg-[#10b98133] px-2.5 py-1 text-[0.625rem] font-semibold text-[#85f8c4]">HDPE</span>
          <span className="rounded-full bg-[#10b98133] px-2.5 py-1 text-[0.625rem] font-semibold text-[#85f8c4]">PP</span>
        </div>
      </div>
      <span className="animate-scan-line absolute inset-x-6 h-px bg-[linear-gradient(90deg,transparent,#85f8c4,transparent)]" />
    </div>
  );
}

export default async function ConsumerHomePage() {
  const viewer = await requireRole(["CONSUMER"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const [wallet, recent, rewards, collectedCount, runningCount, monthly] = await Promise.all([
    getWalletSummary(db, viewer.userId).catch(() => null),
    listHistoryClaims(db, viewer.userId, { limit: 5 }).catch(() => ({ items: [], next_cursor: null })),
    listRewards(db).catch(() => []),
    countConsumerClaims(db, viewer.userId, COLLECTED_STATUSES).catch(() => null),
    countConsumerClaims(db, viewer.userId, RUNNING_STATUSES).catch(() => null),
    listConsumerMonthlyActivity(db, viewer.userId, 6).catch(() => []),
  ]);

  const affordable = wallet ? rewards.filter((reward) => reward.points_cost <= wallet.final_points).length : 0;
  const catalog = rewards.slice(0, 3);

  return (
    <div className="mx-auto grid w-full max-w-6xl min-w-0 grid-cols-1 gap-5 sm:gap-6">
      <section className="animate-fade-up relative overflow-hidden rounded-[1.75rem] border border-[#e2ece6] bg-white p-5 shadow-[0_14px_36px_-24px_rgba(2,21,13,0.35)] sm:p-7">
        <div className="pointer-events-none absolute -top-16 -left-10 size-48 rounded-full bg-[#10b98114] blur-2xl" aria-hidden="true" />
        <div className="relative flex items-center justify-between gap-4">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#ecfdf5] px-3 py-1 text-[0.625rem] font-bold tracking-[0.12em] text-[#006948] uppercase">
              <span className="size-1.5 rounded-full bg-[#10b981]" aria-hidden="true" /> Ruang konsumen
            </span>
            <h1 className="mt-3 font-heading text-[clamp(1.5rem,3.4vw,2rem)] leading-tight font-extrabold tracking-[-0.035em] text-[#131b2e]">
              Halo, {viewer.displayName}! <span aria-hidden="true">🌱</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#3d4a42]">
              Pantau kontribusi daur ulang Anda dan poin hasil verifikasi fisik. Semua angka di ruang ini berasal dari ledger akun Anda sendiri.
            </p>
          </div>
          <WelcomeArt />
        </div>
      </section>

      <section aria-label="Ringkasan dompet" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <article className="animate-fade-up relative min-w-0 overflow-hidden rounded-[1.5rem] border border-[#e2ece6] bg-[linear-gradient(160deg,#ffffff_0%,#f6fbf8_100%)] p-5 shadow-[0_10px_30px_-18px_rgba(2,21,13,0.25)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_36px_-18px_rgba(2,21,13,0.3)] sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[0.625rem] font-bold tracking-[0.14em] text-[#5c6b64] uppercase">Total saldo poin</p>
              <p className="mt-2 flex flex-wrap items-baseline gap-2 font-heading text-[2.25rem] leading-none font-extrabold tracking-[-0.04em] text-[#131b2e] tabular-nums" aria-busy={!wallet}>
                {wallet ? number(wallet.final_points) : <span className="ui-skeleton !my-0 !w-32" aria-hidden="true" />}
                <span className="text-base font-bold text-[#006948]">Poin</span>
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[#5c6b64]">
                {wallet ? (wallet.final_points > 0 ? `Setara ${rupiah(wallet.program_cost_rp)} alokasi program` : "Poin final muncul setelah mitra memverifikasi setoran fisik") : <span role="status" className="sr-only">Memuat saldo dompet</span>}
              </p>
              {wallet ? (
                <p className="mt-1 text-xs font-medium text-[#3d4a42]">Poin tertunda: {number(wallet.pending_points)} poin · belum bisa ditukar</p>
              ) : null}
            </div>
            <span className="grid size-12 flex-none place-items-center rounded-full bg-[linear-gradient(135deg,#fcd34d,#f59e0b)] text-[#3b2500] shadow-[0_10px_20px_-8px_rgba(245,158,11,0.7)]" aria-hidden="true">
              <Icon name="coins" size={22} />
            </span>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link href="/app/history" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#006948] px-4 py-2 text-xs font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#004f35] hover:shadow-[0_10px_20px_-10px_rgba(0,105,72,0.8)]">
              Lihat Riwayat <Icon name="arrow" size={14} />
            </Link>
            <Link href="/app/rewards" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#cfe0d7] bg-white px-4 py-2 text-xs font-bold text-[#006948] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#10b981] hover:bg-[#ecfdf5]">
              Tukar Poin
            </Link>
            <span className="rounded-full bg-[#fffbeb] px-2.5 py-1 text-[0.625rem] font-bold text-[#b15f00]">Insentif program</span>
          </div>
          <span className="absolute inset-x-0 bottom-0 h-1 bg-[linear-gradient(90deg,#006948,#10b981,#fbbf24)]" aria-hidden="true" />
        </article>

        <StatCard label="Diterima" value={collectedCount ?? "—"} hint="kemasan diterima mitra" icon="recycle" tone="emerald" delay={80} />
        <StatCard label="Sedang berjalan" value={runningCount ?? "—"} hint="menunggu konfirmasi atau setoran fisik" icon="scan" tone="sky" delay={140} />
        <StatCard label="Poin tertunda" value={wallet ? number(wallet.pending_points) : "—"} hint="final setelah verifikasi fisik mitra" icon="coins" tone="gold" delay={200} />
      </section>

      <section className="animate-fade-up delay-100 relative overflow-hidden rounded-[1.75rem] bg-[linear-gradient(135deg,#006948_0%,#004f35_52%,#003826_100%)] p-5 text-[#f5fff7] shadow-[0_22px_46px_-24px_rgba(0,56,38,0.8)] sm:p-8">
        <div className="pointer-events-none absolute -top-24 right-1/4 size-64 rounded-full bg-[#10b98133] blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-24 -left-10 size-56 rounded-full bg-[#fbbf2414] blur-3xl" aria-hidden="true" />
        <div className="relative z-10 grid gap-6 lg:grid-cols-[1.35fr_0.9fr] lg:items-center">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.625rem] font-bold tracking-[0.12em] text-[#85f8c4] uppercase">
              Alur klaim · poin final setelah verifikasi fisik
            </span>
            <h2 className="mt-4 font-heading text-[clamp(1.5rem,3.4vw,2.1rem)] leading-tight font-extrabold tracking-[-0.03em] text-white">
              Pindai Kemasan Kosmetik <span className="text-gradient-gold">Kosong</span>
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#c7e6d8]">
              Ambil foto wadah skincare atau botol kosmetik kosong; AI menyarankan kandidat produk, lalu tunjukkan QR ke petugas titik mitra untuk verifikasi fisik dan pencatatan poin final.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link href="/app/scan" className="group inline-flex min-h-12 items-center gap-2 rounded-full bg-[linear-gradient(100deg,#fcd34d,#fbbf24,#f59e0b)] px-5 py-3 font-heading text-sm font-bold text-[#1f1500] shadow-[0_14px_28px_-12px_rgba(251,191,36,0.9)] transition-all duration-300 hover:-translate-y-0.5 hover:brightness-105">
                <Icon name="scan" size={18} /> Mulai Pindai <Icon name="arrow" size={16} className="transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
              <Link href="/cara-kerja" className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition-all duration-300 hover:bg-white/15">
                Lihat cara kerja
              </Link>
            </div>
            <p className="mt-3 text-xs text-[#95d3ba]">Mendukung botol kaca, akrilik, HDPE, PP, dan tube aluminium sesuai katalog produk.</p>
          </div>
          <ScanHeroArt />
        </div>
      </section>

      <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <Panel className="animate-fade-up delay-200 grid content-start gap-4 p-5 sm:p-6" aria-label="Jejak kontribusi dan dampak">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <IconTile icon="chart" tone="emerald" />
              <div>
                <h2 className="font-heading text-base font-bold text-[#131b2e]">Jejak Kontribusi &amp; Dampak</h2>
                <p className="text-xs text-[#5c6b64]">Kemasan yang diterima mitra per bulan dari riwayat klaim Anda</p>
              </div>
            </div>
            <span className="rounded-full bg-[#ecfdf5] px-2.5 py-1 text-[0.625rem] font-bold text-[#006948]">6 bulan terakhir</span>
          </div>

          <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
            <p className="font-heading text-[2.4rem] leading-none font-extrabold tracking-[-0.04em] text-[#006948] tabular-nums">
              {collectedCount ?? "—"}
            </p>
            <p className="pb-1 font-heading text-sm font-bold text-[#131b2e]">kemasan diterima mitra</p>
          </div>
          <p className="-mt-2 text-xs leading-relaxed text-[#3d4a42]">
            {wallet ? `Setara ${rupiah(wallet.program_cost_rp)} alokasi program dari ledger akun Anda. Poin final hanya setelah verifikasi fisik.` : "Ringkasan ledger sedang dimuat."}
          </p>

          <div className="rounded-[1.25rem] border border-[#e2ece6] bg-[#f8fbf9] p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="font-heading text-xs font-bold text-[#131b2e]">Tren Kemasan Diterima</p>
              <p className="text-[0.625rem] font-semibold text-[#5c6b64]">{monthly.length ? `${monthly[0].label} – ${monthly[monthly.length - 1].label}` : "Belum ada data"}</p>
            </div>
            {monthly.length ? (
              <ActivityLineChart
                ariaLabel={`Jumlah kemasan diterima mitra per bulan: ${monthly.map((point) => `${point.label} ${point.accepted}`).join(", ")}`}
                points={monthly.map((point) => ({ label: point.label, value: point.accepted, detail: `${point.total} klaim dibuat` }))}
              />
            ) : (
              <div className="grid h-40 place-items-center rounded-xl border border-dashed border-[#cfe0d7] bg-white/60 text-center text-xs text-[#5c6b64]">
                Grafik muncul setelah ada aktivitas klaim pada akun ini.
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="group flex items-center gap-3 rounded-[1.15rem] bg-[#eff6ff] px-4 py-3 transition-transform duration-300 hover:-translate-y-0.5">
              <span className="grid size-10 flex-none place-items-center rounded-2xl bg-white text-[#075985] shadow-[0_6px_14px_-8px_rgba(7,89,133,0.6)]" aria-hidden="true"><Icon name="coins" size={18} /></span>
              <div className="min-w-0">
                <p className="font-heading text-lg leading-tight font-extrabold text-[#131b2e] tabular-nums">{wallet ? number(wallet.final_points) : "—"} <span className="text-xs font-bold text-[#075985]">poin</span></p>
                <p className="truncate text-[0.6875rem] text-[#3d4a42]">Poin final dari ledger</p>
              </div>
            </div>
            <div className="group flex items-center gap-3 rounded-[1.15rem] bg-[#ecfdf5] px-4 py-3 transition-transform duration-300 hover:-translate-y-0.5">
              <span className="grid size-10 flex-none place-items-center rounded-2xl bg-white text-[#006948] shadow-[0_6px_14px_-8px_rgba(0,105,72,0.6)]" aria-hidden="true"><Icon name="recycle" size={18} /></span>
              <div className="min-w-0">
                <p className="font-heading text-lg leading-tight font-extrabold text-[#131b2e] tabular-nums">{runningCount ?? "—"} <span className="text-xs font-bold text-[#006948]">klaim</span></p>
                <p className="truncate text-[0.6875rem] text-[#3d4a42]">Sedang berjalan</p>
              </div>
            </div>
          </div>
        </Panel>

        <Panel className="animate-fade-up delay-300 grid content-start gap-4 p-5 sm:p-6" aria-label="Katalog reward">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <IconTile icon="coins" tone="gold" />
              <div>
                <h2 className="font-heading text-base font-bold text-[#131b2e]">Katalog Reward</h2>
                <p className="text-xs text-[#5c6b64]">Tukarkan poin dengan reward</p>
              </div>
            </div>
            <Link href="/app/rewards" className="inline-flex items-center gap-1 text-xs font-bold text-[#006948] transition-colors hover:text-[#004f35]">
              Semua <Icon name="arrow" size={14} />
            </Link>
          </div>

          {catalog.length === 0 ? (
            <EmptyState icon="box" title="Katalog belum tersedia" body="Reward belum dapat dimuat. Coba muat ulang halaman ini." />
          ) : (
            <ul className="grid min-w-0 grid-cols-1 gap-2.5">
              {catalog.map((reward, index) => {
                const category = reward.category as RewardCategory;
                return (
                  <li key={reward.id} className="min-w-0 animate-fade-up" style={{ animationDelay: `${280 + index * 60}ms` }}>
                    <Link href="/app/rewards" className="group flex items-center justify-between gap-3 rounded-[1.1rem] border border-[#e2ece6] bg-[#fbfdfc] p-3.5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#fbbf2466] hover:bg-white hover:shadow-[0_12px_24px_-18px_rgba(2,21,13,0.4)]">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-10 flex-none place-items-center rounded-xl bg-[#fffbeb] text-[#b15f00] transition-transform duration-300 group-hover:scale-105">
                          <Icon name={category === "GREEN_IMPACT" ? "leaf" : category === "CASH_OUT" ? "coins" : category === "LIFESTYLE" ? "box" : "spark"} size={18} />
                        </span>
                        <div className="min-w-0">
                          <p className="line-clamp-2 font-heading text-sm leading-snug font-bold text-[#131b2e]">{reward.title}</p>
                          <p className="mt-0.5 truncate text-[0.6875rem] text-[#5c6b64]">{category === "CASH_OUT" ? "Konversi saldo" : reward.badge ?? REWARD_CATEGORY_LABEL[category] ?? "Reward"}</p>
                        </div>
                      </div>
                      <span className="flex flex-none items-center gap-1 rounded-full bg-[#ecfdf5] px-2.5 py-1 font-heading text-xs font-bold text-[#006948] tabular-nums">
                        {number(reward.points_cost)} Poin
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-auto flex items-center justify-between gap-3 rounded-[1.15rem] bg-[#f8fbf9] px-4 py-3">
            <p className="text-xs leading-relaxed text-[#3d4a42]">
              Poin Anda saat ini cukup untuk <strong className="font-heading text-sm text-[#006948] tabular-nums">{wallet ? affordable : "—"}</strong> jenis reward.
            </p>
            <Link href="/app/rewards" className="grid size-10 flex-none place-items-center rounded-full bg-[#006948] text-white transition-all duration-300 hover:scale-105 hover:bg-[#004f35]" aria-label="Lihat semua reward">
              <Icon name="arrow" size={16} />
            </Link>
          </div>
        </Panel>
      </div>

      <Panel className="animate-fade-up delay-300 grid gap-4 p-5 sm:p-6" aria-label="Aktivitas terakhir">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <IconTile icon="doc" tone="emerald" />
            <div>
              <h2 className="font-heading text-base font-bold text-[#131b2e]">Aktivitas Terakhir</h2>
              <p className="text-xs text-[#5c6b64]">Status klaim terbaru akun Anda</p>
            </div>
          </div>
          <Link href="/app/history" className="inline-flex items-center gap-1 text-xs font-bold text-[#006948] transition-colors hover:text-[#004f35]">
            Lihat semua <Icon name="arrow" size={14} />
          </Link>
        </div>

        {recent.items.length === 0 ? (
          <EmptyState icon="scan" title="Belum ada aktivitas" body="Mulai dengan memindai kemasan kosmetik pertama Anda untuk melihat riwayat di sini.">
            <Link href="/app/scan" className="mt-1 inline-flex min-h-10 items-center gap-2 rounded-full bg-[#006948] px-4 py-2 text-xs font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#004f35]">
              <Icon name="scan" size={15} /> Pindai sekarang
            </Link>
          </EmptyState>
        ) : (
          <ul className="grid min-w-0 grid-cols-1 gap-2.5 md:grid-cols-2">
            {recent.items.map((claim, index) => (
              <li key={claim.id} className="min-w-0 animate-fade-up" style={{ animationDelay: `${220 + index * 50}ms` }}>
                <Link href={`/app/scan/${claim.id}`} className="group flex flex-wrap items-center justify-between gap-3 rounded-[1.1rem] border border-[#e2ece6] bg-[#fbfdfc] p-3.5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#10b98166] hover:bg-white hover:shadow-[0_12px_24px_-18px_rgba(2,21,13,0.4)]">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="grid size-10 flex-none place-items-center rounded-xl bg-[#ecfdf5] font-heading text-xs font-bold text-[#006948]">#{claim.id.slice(0, 4).toUpperCase()}</span>
                    <div className="min-w-0">
                      <p className="truncate font-heading text-sm font-bold text-[#131b2e]">
                        {claim.product ? claim.product.name : `Klaim #${claim.id.slice(0, 8)}`}
                      </p>
                      <p className="mt-0.5 truncate text-[0.6875rem] text-[#5c6b64]">
                        {dateLabel(claim.created_at)} WIB
                        {claim.product ? ` · ${materialLabel(claim.product.material_category)}` : ""}
                        {claim.point_name ? ` · ${claim.point_name}` : ""}
                      </p>
                    </div>
                  </div>
                  <span className="flex-none"><StatusChip status={claim.status} /></span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-1 grid gap-3 rounded-[1.15rem] border border-[#e2ece6] bg-[#f8fbf9] p-4 sm:grid-cols-3">
          {[
            { no: "01", title: "Pindai kemasan", body: "AI menyarankan kandidat produk dari katalog produk." },
            { no: "02", title: "Tunjukkan QR", body: "Petugas mitra menimbang dan memeriksa fisik kemasan." },
            { no: "03", title: "Poin final", body: "Poin tercatat di ledger setelah verifikasi." },
          ].map((step) => (
            <div key={step.no} className="flex gap-3">
              <span className="grid size-7 flex-none place-items-center rounded-full bg-[#006948] font-heading text-[0.625rem] font-bold text-white">{step.no}</span>
              <div className="min-w-0">
                <p className="font-heading text-xs font-bold text-[#131b2e]">{step.title}</p>
                <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-[#5c6b64]">{step.body}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="text-[0.6875rem] leading-relaxed text-[#5c6b64]">Belum ada pencairan tunai; nilai rupiah adalah alokasi program.</p>
      </Panel>
    </div>
  );
}

export const instant = false;
