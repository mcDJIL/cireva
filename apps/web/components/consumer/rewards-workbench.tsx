"use client";
import { useMemo, useState } from "react";
import { Notice } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { ApiError, claimApi } from "@/lib/claims/client";
import type { RewardCategory } from "./labels";
import { EmptyState, IconTile, Panel, type IconName } from "./ui";

export type RewardItem = { id: string; title: string; description: string; category: RewardCategory; badge: string | null; points_cost: number };
export type RedemptionItem = { id: string; points_debit: number; voucher_code: string | null; status: string; created_at: string; title: string; category: RewardCategory };
export type Wallet = { final_points: number; pending_points: number };

const idr = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const number = (value: number) => new Intl.NumberFormat("id-ID").format(value);
const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));
const CATEGORY_LABEL: Record<RewardCategory, string> = {
  BEAUTY_SKINCARE: "Beauty & Skincare", LIFESTYLE: "Lifestyle", CASH_OUT: "Konversi Saldo Demo", GREEN_IMPACT: "Dampak Hijau",
};
const CATEGORY_ICON: Record<RewardCategory, IconName> = {
  BEAUTY_SKINCARE: "spark", LIFESTYLE: "box", CASH_OUT: "coins", GREEN_IMPACT: "leaf",
};
const CATEGORY_TONE: Record<RewardCategory, "emerald" | "mint" | "gold" | "sky"> = {
  BEAUTY_SKINCARE: "mint", LIFESTYLE: "sky", CASH_OUT: "gold", GREEN_IMPACT: "emerald",
};
const FILTERS: Array<{ key: "all" | RewardCategory; label: string }> = [
  { key: "all", label: "Semua" },
  { key: "BEAUTY_SKINCARE", label: "Beauty & Skincare" },
  { key: "LIFESTYLE", label: "Lifestyle" },
  { key: "CASH_OUT", label: "Konversi Saldo Demo" },
  { key: "GREEN_IMPACT", label: "Dampak Hijau" },
];
const HISTORY_FILTERS: Array<{ key: "all" | "voucher" | "cash" | "green"; label: string }> = [
  { key: "all", label: "Semua" },
  { key: "cash", label: "Konversi Saldo" },
  { key: "voucher", label: "Voucher" },
  { key: "green", label: "Dampak Hijau" },
];

const dialogClass = "confirm-dialog !w-[min(31rem,calc(100vw-1rem))] !rounded-[1.75rem] !p-0 !shadow-[0_30px_70px_-20px_rgba(2,21,13,0.6)]";
const pillActive = "bg-[#006948] text-white shadow-[0_10px_20px_-12px_rgba(0,105,72,0.9)]";
const pillIdle = "border border-[#e2ece6] bg-white text-[#3d4a42] hover:-translate-y-0.5 hover:border-[#10b981] hover:bg-[#ecfdf5] hover:text-[#006948]";

export function RewardsWorkbench({ rewards, wallet, redemptions, consumerName }: {
  rewards: RewardItem[]; wallet: Wallet; redemptions: RedemptionItem[]; consumerName: string;
}) {
  const [balance, setBalance] = useState(wallet.final_points);
  const [pending] = useState(wallet.pending_points);
  const [history, setHistory] = useState(redemptions);
  const [filter, setFilter] = useState<"all" | RewardCategory>("all");
  const [target, setTarget] = useState<RewardItem | null>(null);
  const [withdraw, setWithdraw] = useState<RewardItem | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<"all" | "voucher" | "cash" | "green">("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ voucher_code: string | null; remaining_points: number; title: string } | null>(null);

  const visible = filter === "all" ? rewards : rewards.filter((item) => item.category === filter);
  const cashOptions = useMemo(() => rewards.filter((item) => item.category === "CASH_OUT").sort((a, b) => a.points_cost - b.points_cost), [rewards]);
  const totalRedeemed = history.reduce((sum, item) => sum + item.points_debit, 0);
  const totalCash = history.filter((item) => item.category === "CASH_OUT").reduce((sum, item) => sum + item.points_debit, 0);
  const affordable = rewards.filter((item) => item.points_cost <= balance).length;
  const visibleHistory = historyFilter === "all" ? history
    : historyFilter === "voucher" ? history.filter((item) => item.voucher_code)
      : historyFilter === "cash" ? history.filter((item) => item.category === "CASH_OUT")
        : history.filter((item) => item.category === "GREEN_IMPACT");

  const redeem = async (reward: RewardItem) => {
    setBusy(true);
    setError(null);
    try {
      const data = await claimApi<{ redemption_id: string; remaining_points: number; voucher_code: string | null; title: string }>(
        `/api/v1/rewards/${reward.id}/redeem`,
        {
          method: "POST", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
          body: "{}",
        },
      );
      setBalance(data.remaining_points);
      setReceipt({ voucher_code: data.voucher_code, remaining_points: data.remaining_points, title: data.title });
      setHistory((items) => [{
        id: data.redemption_id, points_debit: reward.points_cost, voucher_code: data.voucher_code,
        status: "COMPLETED", created_at: new Date().toISOString(), title: data.title, category: reward.category,
      }, ...items]);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl min-w-0 grid-cols-1 gap-5 sm:gap-6">
      <header className="animate-fade-up flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#ecfdf5] px-3 py-1 text-[0.625rem] font-bold tracking-[0.12em] text-[#006948] uppercase">
            <span className="size-1.5 rounded-full bg-[#10b981]" aria-hidden="true" /> Katalog reward &amp; poin
          </span>
          <h1 className="mt-3 font-heading text-[clamp(1.55rem,3.6vw,2.2rem)] leading-tight font-extrabold tracking-[-0.035em] text-[#131b2e]">
            Rewards &amp; <span className="text-[#006948]">Poin Hijau</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#3d4a42]">
            Tukarkan poin hasil daur ulang demo menjadi voucher mitra fiktif, konversi saldo demo yang tercatat di ledger, atau catatan kontribusi hijau.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-[#e2ece6] bg-white px-3.5 py-2 text-xs font-semibold text-[#3d4a42] shadow-[0_8px_20px_-16px_rgba(2,21,13,0.35)]">
          <span className="size-2 rounded-full bg-[#fbbf24]" aria-hidden="true" /> {rewards.length} reward demo · {consumerName}
        </span>
      </header>

      <section className="animate-fade-up delay-100 relative overflow-hidden rounded-[1.75rem] bg-[linear-gradient(135deg,#006948_0%,#004f35_50%,#003826_100%)] p-5 text-[#f5fff7] shadow-[0_22px_46px_-24px_rgba(0,56,38,0.8)] sm:p-8">
        <div className="pointer-events-none absolute -top-24 -right-10 size-64 rounded-full bg-[#10b98133] blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-24 -left-10 size-56 rounded-full bg-[#fbbf2414] blur-3xl" aria-hidden="true" />
        <div className="relative z-10 grid gap-6 lg:grid-cols-[1.3fr_0.7fr] lg:items-center">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.625rem] font-bold tracking-[0.12em] text-[#85f8c4] uppercase">
              <span className="size-1.5 rounded-full bg-[#fbbf24]" aria-hidden="true" /> Total saldo poin (demo)
            </span>
            <p className="mt-4 flex flex-wrap items-baseline gap-2 font-heading text-[clamp(2.2rem,5vw,3rem)] leading-none font-extrabold tracking-[-0.04em] text-white tabular-nums">
              {number(balance)} <span className="text-xl font-bold text-[#fbbf24] sm:text-2xl">Poin</span>
            </p>
            <p className="mt-2 text-sm font-semibold text-[#e2eae5]">Setara {idr(balance * 25)} alokasi demo (Rp25/poin) · tertunda +{number(pending)} poin</p>
            <p className="mt-2 max-w-xl text-xs leading-relaxed text-[#a7cdbd]">Saldo berasal dari ledger append-only klaim terverifikasi. Tidak ada transfer bank, e-wallet, atau uang tunai nyata.</p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <button type="button" onClick={() => { setReceipt(null); setError(null); setWithdraw(cashOptions[0] ?? null); }} className="group inline-flex min-h-11 items-center gap-2 rounded-full bg-[linear-gradient(100deg,#fcd34d,#fbbf24,#f59e0b)] px-5 py-2.5 text-sm font-bold text-[#1f1500] shadow-[0_14px_28px_-12px_rgba(251,191,36,0.9)] transition-all duration-300 hover:-translate-y-0.5 hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-55" disabled={cashOptions.length === 0}>
                Konversi Saldo (demo) <Icon name="arrow" size={16} className="transition-transform duration-300 group-hover:translate-x-1" />
              </button>
              <button type="button" onClick={() => { setHistoryFilter("all"); setHistoryOpen(true); }} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white transition-all duration-300 hover:bg-white/15">
                <Icon name="doc" size={16} /> Riwayat Penukaran
              </button>
            </div>
          </div>
          <div className="relative mx-auto hidden size-40 place-items-center sm:grid" aria-hidden="true">
            <div className="animate-float relative grid size-36 place-items-center rounded-full bg-[conic-gradient(from_200deg,#fde68a,#fbbf24,#d9a122,#fde68a)] shadow-[0_18px_40px_#02150d66]">
              <div className="grid size-24 place-items-center rounded-full bg-[linear-gradient(160deg,#fde68a,#f59e0b)] text-[#7a5200] shadow-inner">
                <Icon name="leaf" size={38} />
              </div>
            </div>
            <span className="absolute top-2 -right-4 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[0.625rem] font-bold text-[#85f8c4] backdrop-blur">Ledger demo</span>
            <span className="absolute bottom-2 -left-6 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[0.625rem] font-bold text-[#e2eae5] backdrop-blur">Tanpa biaya</span>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="-mx-1 flex max-w-full flex-wrap gap-2 px-1 py-1" role="group" aria-label="Filter kategori reward">
          {FILTERS.map((item) => (
            <button key={item.key} type="button" onClick={() => setFilter(item.key)} aria-pressed={filter === item.key}
              className={`inline-flex min-h-9 items-center rounded-full px-4 py-1.5 text-xs font-bold transition-all duration-300 ${filter === item.key ? pillActive : pillIdle}`}>
              {item.label}
            </button>
          ))}
        </div>
        <p className="text-[0.6875rem] text-[#5c6b64]">Poin Anda cukup untuk <strong className="text-[#006948]">{affordable}</strong> reward</p>
      </div>

      {visible.length === 0 ? (
        <Panel className="p-5 sm:p-6">
          <EmptyState icon="box" title="Belum ada reward di kategori ini" body="Coba pilih kategori lain atau lihat semua reward demo yang tersedia." />
        </Panel>
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((reward, index) => {
            const enough = balance >= reward.points_cost;
            const badgeLabel = reward.badge === "Terpopuler" ? "Terpopuler" : reward.category === "CASH_OUT" ? "Konversi Saldo Demo" : reward.badge ?? CATEGORY_LABEL[reward.category];
            return (
              <article key={reward.id} style={{ animationDelay: `${140 + index * 50}ms` }} className="animate-fade-up group flex min-w-0 flex-col gap-3 rounded-[1.5rem] border border-[#e2ece6] bg-white p-5 shadow-[0_10px_30px_-18px_rgba(2,21,13,0.25)] transition-all duration-300 hover:-translate-y-1 hover:border-[#10b98166] hover:shadow-[0_20px_38px_-20px_rgba(2,21,13,0.32)]">
                <div className="flex items-start justify-between gap-3">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.625rem] font-bold tracking-[0.08em] uppercase ${reward.badge === "Terpopuler" ? "bg-[#fffbeb] text-[#b15f00]" : "bg-[#ecfdf5] text-[#006948]"}`}>
                    {badgeLabel}
                  </span>
                  <span className="transition-transform duration-300 group-hover:scale-105"><IconTile icon={CATEGORY_ICON[reward.category]} tone={CATEGORY_TONE[reward.category]} /></span>
                </div>
                <div className="min-w-0">
                  <h2 className="font-heading text-base leading-snug font-bold break-words text-[#131b2e]">{reward.title}</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#5c6b64]">{reward.description}</p>
                </div>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[#e2ece6] pt-4">
                  <div>
                    <p className="text-[0.625rem] font-bold tracking-[0.12em] text-[#5c6b64] uppercase">Biaya</p>
                    <p className="mt-0.5 flex items-center gap-1.5 font-heading text-lg font-extrabold text-[#006948] tabular-nums"><Icon name="coins" size={16} className="text-[#f59e0b]" /> {number(reward.points_cost)} Poin</p>
                  </div>
                  <button type="button" onClick={() => { setReceipt(null); setError(null); setTarget(reward); }} disabled={!enough}
                    className={`inline-flex min-h-10 items-center justify-center rounded-full px-4 py-2 text-xs font-bold transition-all duration-300 ${enough ? "bg-[linear-gradient(100deg,#006948,#10b981)] text-white shadow-[0_10px_20px_-12px_rgba(0,105,72,0.9)] hover:-translate-y-0.5 hover:brightness-105" : "cursor-not-allowed bg-[#f2f3ff] text-[#5c6b64] opacity-70"}`}
                    title={enough ? undefined : "Poin tidak cukup"}>
                    Tukar Poin
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="flex items-start gap-2 text-[0.6875rem] leading-relaxed text-[#5c6b64]">
        <Icon name="shield" size={14} className="mt-0.5 flex-none text-[#006948]" /> Setiap penukaran dicatat atomik di ledger demo (debit poin, tanpa saldo negatif). Bukan sertifikasi resmi dan bukan pembayaran.
      </p>

      <dialog ref={(node) => { if (target && node && !node.open) node.showModal(); if (!target && node?.open) node.close(); }} aria-label="Konfirmasi tukar poin" className={dialogClass}
        onClose={() => setTarget(null)} onClick={(event) => { if (event.target === event.currentTarget) setTarget(null); }}>
        {target ? <div className="grid gap-4 p-5 sm:gap-5 sm:p-7">
          <header className="flex items-start justify-between gap-4">
            <span className="grid size-12 place-items-center rounded-full bg-[linear-gradient(135deg,#fcd34d,#f59e0b)] text-[#3b2500] shadow-[0_10px_20px_-8px_rgba(245,158,11,0.7)]"><Icon name={CATEGORY_ICON[target.category]} size={22} /></span>
            <button type="button" onClick={() => setTarget(null)} className="grid size-9 place-items-center rounded-full text-[#5c6b64] transition-colors hover:bg-[#f2f3ff] hover:text-[#131b2e]" aria-label="Tutup dialog"><Icon name="close" size={18} /></button>
          </header>
          <div className="grid gap-1">
            <h2 className="font-heading text-xl font-extrabold tracking-[-0.02em] text-[#131b2e]">Tukar Poin Hadiah</h2>
            <p className="text-xs leading-relaxed text-[#5c6b64]">Konfirmasi penukaran poin untuk reward demo pilihan Anda.</p>
          </div>
          <div className="grid gap-2 rounded-[1.25rem] border border-[#e2ece6] bg-[#f8fbf9] p-4">
            <p className="font-heading text-sm font-bold break-words text-[#131b2e]">{target.title}</p>
            <p className="text-[0.6875rem] leading-relaxed text-[#5c6b64]">{target.description}</p>
          </div>
          <dl className="grid gap-2.5 rounded-[1.25rem] border border-[#e2ece6] p-4 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-xs text-[#5c6b64]">Saldo poin tersedia</dt><dd className="text-xs font-semibold text-[#131b2e] tabular-nums">{number(balance)} Poin</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-xs text-[#5c6b64]">Biaya penukaran</dt><dd className="text-xs font-semibold text-[#a82828] tabular-nums">−{number(target.points_cost)} Poin</dd></div>
            <div className="flex justify-between gap-4 border-t border-[#e2ece6] pt-2.5"><dt className="text-xs font-bold text-[#131b2e]">Sisa poin setelah tukar</dt><dd className="font-heading text-sm font-extrabold text-[#006948] tabular-nums">{number(balance - target.points_cost)} Poin</dd></div>
          </dl>
          {receipt ? <Notice tone="success">
            Penukaran berhasil: {receipt.title}. Sisa saldo {receipt.remaining_points} poin.
            {receipt.voucher_code ? <> Kode voucher demo Anda: <strong className="font-mono">{receipt.voucher_code}</strong> (tercatat di riwayat).</> : null}
          </Notice> : null}
          {error ? <p role="alert" className="rounded-xl bg-[#fff1f1] px-4 py-3 text-sm text-[#a82828]">{error}</p> : null}
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={() => setTarget(null)} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-[#cfe0d7] bg-white px-4 py-2.5 text-sm font-bold text-[#006948] transition-colors hover:bg-[#ecfdf5]">Batal</button>
            <button type="button" onClick={() => redeem(target)} disabled={busy} className="inline-flex min-h-11 flex-[2] items-center justify-center gap-2 rounded-full bg-[linear-gradient(100deg,#006948,#10b981)] px-4 py-2.5 text-sm font-bold text-white shadow-[0_14px_28px_-14px_rgba(0,105,72,0.9)] transition-all duration-300 hover:brightness-105 disabled:opacity-55">
              {busy ? <><span className="ui-spinner" aria-hidden="true" /> Memproses…</> : receipt ? "Tukar lagi" : `Konfirmasi Tukar · ${target.points_cost} Poin`}
            </button>
          </div>
        </div> : null}
      </dialog>

      <dialog ref={(node) => { if (withdraw && node && !node.open) node.showModal(); if (!withdraw && node?.open) node.close(); }} aria-label="Konversi saldo demo" className={dialogClass}
        onClose={() => setWithdraw(null)} onClick={(event) => { if (event.target === event.currentTarget) setWithdraw(null); }}>
        {withdraw ? <div className="grid gap-4 p-5 sm:gap-5 sm:p-7">
          <header className="flex items-start justify-between gap-4">
            <span className="grid size-12 place-items-center rounded-full bg-[linear-gradient(135deg,#fcd34d,#f59e0b)] text-[#3b2500] shadow-[0_10px_20px_-8px_rgba(245,158,11,0.7)]"><Icon name="leaf" size={22} /></span>
            <button type="button" onClick={() => setWithdraw(null)} className="grid size-9 place-items-center rounded-full text-[#5c6b64] transition-colors hover:bg-[#f2f3ff] hover:text-[#131b2e]" aria-label="Tutup dialog"><Icon name="close" size={18} /></button>
          </header>
          <div className="grid gap-1">
            <h2 className="font-heading text-xl font-extrabold tracking-[-0.02em] text-[#131b2e]">Konversi Saldo (Simulasi Demo)</h2>
            <p className="text-xs leading-relaxed text-[#5c6b64]">Konversi poin menjadi saldo demo tercatat di ledger. Tanpa transfer bank, e-wallet, atau tunai.</p>
          </div>
          <div className="grid gap-2 rounded-[1.25rem] border border-[#e2ece6] bg-[#f8fbf9] p-4 text-sm">
            <div className="flex items-center justify-between gap-2"><span className="text-xs text-[#5c6b64]">Saldo tersedia</span><span className="text-xs font-semibold text-[#131b2e] tabular-nums">{number(balance)} Poin</span></div>
            <div className="flex items-center justify-between gap-2"><span className="text-xs text-[#5c6b64]">Tujuan</span><span className="text-xs font-semibold text-[#131b2e]">Saldo demo Cireva (ledger)</span></div>
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#ecfdf5] px-2.5 py-1 text-[0.625rem] font-bold text-[#006948]"><Icon name="check" size={12} /> Tanpa biaya admin · simulasi</span>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-xs font-bold text-[#131b2e]">Pilih nominal konversi</legend>
            <div className="grid gap-2">
              {cashOptions.map((option) => {
                const selected = withdraw.id === option.id;
                return (
                  <label key={option.id} className={`flex cursor-pointer items-center justify-between gap-2 rounded-[1.1rem] border p-3.5 transition-all duration-300 ${selected ? "border-[#10b981] bg-[#ecfdf5] shadow-[0_10px_22px_-16px_rgba(0,105,72,0.7)]" : "border-[#e2ece6] bg-white hover:border-[#10b98166]"}`}>
                    <input type="radio" name="nominal" className="sr-only" checked={selected} onChange={() => { setWithdraw(option); setReceipt(null); setError(null); }} />
                    <span className="flex items-center gap-2 font-heading text-sm font-bold text-[#131b2e]"><span className="grid size-8 place-items-center rounded-xl bg-[#fffbeb] text-[#b15f00]"><Icon name="coins" size={15} /></span> {number(option.points_cost)} Poin</span>
                    <span className="text-xs font-bold text-[#006948] tabular-nums">= {idr(option.points_cost * 25)}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <dl className="grid gap-2.5 rounded-[1.25rem] border border-[#e2ece6] p-4 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-xs text-[#5c6b64]">Nilai konversi</dt><dd className="text-xs font-semibold text-[#131b2e] tabular-nums">{idr(withdraw.points_cost * 25)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-xs text-[#5c6b64]">Biaya admin</dt><dd className="text-xs font-semibold text-[#131b2e]">Rp0 (gratis)</dd></div>
            <div className="flex justify-between gap-4 border-t border-[#e2ece6] pt-2.5"><dt className="text-xs font-bold text-[#131b2e]">Sisa poin</dt><dd className="font-heading text-sm font-extrabold text-[#006948] tabular-nums">{number(balance - withdraw.points_cost)} Poin</dd></div>
          </dl>
          {receipt ? <Notice tone="success">Konversi berhasil: saldo demo +{idr((withdraw.points_cost) * 25)} tercatat. Sisa saldo {receipt.remaining_points} poin. Bukan uang nyata.</Notice> : null}
          {error ? <p role="alert" className="rounded-xl bg-[#fff1f1] px-4 py-3 text-sm text-[#a82828]">{error}</p> : null}
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={() => setWithdraw(null)} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-[#cfe0d7] bg-white px-4 py-2.5 text-sm font-bold text-[#006948] transition-colors hover:bg-[#ecfdf5]">Batal</button>
            <button type="button" onClick={() => redeem(withdraw)} disabled={busy} className="inline-flex min-h-11 flex-[2] items-center justify-center gap-2 rounded-full bg-[linear-gradient(100deg,#006948,#10b981)] px-4 py-2.5 text-sm font-bold text-white shadow-[0_14px_28px_-14px_rgba(0,105,72,0.9)] transition-all duration-300 hover:brightness-105 disabled:opacity-55">
              {busy ? <><span className="ui-spinner" aria-hidden="true" /> Memproses…</> : <>Konfirmasi Konversi <Icon name="arrow" size={16} /></>}
            </button>
          </div>
        </div> : null}
      </dialog>

      <dialog ref={(node) => { if (historyOpen && node && !node.open) node.showModal(); if (!historyOpen && node?.open) node.close(); }} aria-label="Riwayat penukaran" className={dialogClass}
        onClose={() => setHistoryOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) setHistoryOpen(false); }}>
        <div className="grid gap-4 p-5 sm:gap-5 sm:p-7">
          <header className="flex items-start justify-between gap-4">
            <span className="grid size-12 place-items-center rounded-full bg-[#ecfdf5] text-[#006948]"><Icon name="doc" size={22} /></span>
            <button type="button" onClick={() => setHistoryOpen(false)} className="grid size-9 place-items-center rounded-full text-[#5c6b64] transition-colors hover:bg-[#f2f3ff] hover:text-[#131b2e]" aria-label="Tutup dialog"><Icon name="close" size={18} /></button>
          </header>
          <div className="grid gap-1">
            <h2 className="font-heading text-xl font-extrabold tracking-[-0.02em] text-[#131b2e]">Riwayat Penukaran Poin &amp; Saldo</h2>
            <p className="text-xs leading-relaxed text-[#5c6b64]">Pantau konversi saldo demo, kode voucher, dan kontribusi hijau Anda.</p>
          </div>
          <dl className="grid grid-cols-1 gap-3 rounded-[1.25rem] border border-[#e2ece6] bg-[#f8fbf9] p-4 text-center sm:grid-cols-3">
            <div><dt className="text-[0.625rem] font-semibold tracking-wide text-[#5c6b64] uppercase">Total poin ditukar</dt><dd className="mt-1 font-heading text-lg font-extrabold text-[#131b2e] tabular-nums">{number(totalRedeemed)} Poin</dd></div>
            <div><dt className="text-[0.625rem] font-semibold tracking-wide text-[#5c6b64] uppercase">Konversi saldo demo</dt><dd className="mt-1 font-heading text-lg font-extrabold text-[#006948] tabular-nums">{idr(totalCash * 25)}</dd></div>
            <div><dt className="text-[0.625rem] font-semibold tracking-wide text-[#5c6b64] uppercase">Transaksi</dt><dd className="mt-1 font-heading text-lg font-extrabold text-[#131b2e]">{history.length} item</dd></div>
          </dl>
          <div className="flex flex-wrap gap-2">
            {HISTORY_FILTERS.map((item) => <button key={item.key} type="button" onClick={() => setHistoryFilter(item.key)} aria-pressed={historyFilter === item.key}
              className={`inline-flex min-h-9 items-center rounded-full px-4 py-1.5 text-xs font-bold transition-all duration-300 ${historyFilter === item.key ? pillActive : pillIdle}`}>{item.label}</button>)}
          </div>
          <ul className="grid max-h-80 gap-2 overflow-auto pr-1">
            {visibleHistory.length === 0 ? <li><EmptyState icon="coins" title="Belum ada penukaran" body="Tukarkan poin Anda untuk melihat riwayat di sini." /></li> : null}
            {visibleHistory.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[1.1rem] border border-[#e2ece6] bg-[#fbfdfc] p-3.5">
              <div className="grid min-w-0 gap-1">
                <p className="font-heading text-sm font-bold break-words text-[#131b2e]">{item.title}</p>
                <p className="text-[0.6875rem] text-[#5c6b64]">{dateLabel(item.created_at)} WIB{item.voucher_code ? <> · Kode: <span className="font-mono font-semibold text-[#006948]">{item.voucher_code}</span></> : null}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-heading text-xs font-bold text-[#a82828] tabular-nums">−{item.points_debit} Poin</span>
                <span className="rounded-full bg-[#ecfdf5] px-2.5 py-1 text-[0.625rem] font-bold text-[#006948]">Berhasil</span>
              </div>
            </li>)}
          </ul>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={() => setHistoryOpen(false)} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-[#cfe0d7] bg-white px-4 py-2.5 text-sm font-bold text-[#006948] transition-colors hover:bg-[#ecfdf5]">Tutup</button>
            <button type="button" onClick={() => { setHistoryOpen(false); setReceipt(null); setError(null); setTarget(cashOptions[0] ?? rewards[0] ?? null); }} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[linear-gradient(100deg,#006948,#10b981)] px-4 py-2.5 text-sm font-bold text-white shadow-[0_14px_28px_-14px_rgba(0,105,72,0.9)] transition-all duration-300 hover:brightness-105">
              <Icon name="coins" size={16} /> Tukar Poin Lagi
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
