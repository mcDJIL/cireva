"use client";
import { useMemo, useState } from "react";
import { Badge, Notice } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { ApiError, claimApi } from "@/lib/claims/client";
import type { RewardCategory } from "./labels";

export type RewardItem = { id: string; title: string; description: string; category: RewardCategory; badge: string | null; points_cost: number };
export type RedemptionItem = { id: string; points_debit: number; voucher_code: string | null; status: string; created_at: string; title: string; category: RewardCategory };
export type Wallet = { final_points: number; pending_points: number };

const idr = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));
const CATEGORY_LABEL: Record<RewardCategory, string> = {
  BEAUTY_SKINCARE: "Beauty & Skincare", LIFESTYLE: "Lifestyle", CASH_OUT: "Konversi Tunai", GREEN_IMPACT: "Dampak Hijau",
};
const CATEGORY_ICON: Record<RewardCategory, Parameters<typeof Icon>[0]["name"]> = {
  BEAUTY_SKINCARE: "spark", LIFESTYLE: "box", CASH_OUT: "coins", GREEN_IMPACT: "leaf",
};
const FILTERS: Array<{ key: "all" | RewardCategory; label: string }> = [
  { key: "all", label: "Semua" },
  { key: "BEAUTY_SKINCARE", label: "Beauty & Skincare" },
  { key: "LIFESTYLE", label: "Lifestyle" },
  { key: "CASH_OUT", label: "Konversi Tunai" },
  { key: "GREEN_IMPACT", label: "Dampak Hijau" },
];
const HISTORY_FILTERS: Array<{ key: "all" | "voucher" | "cash" | "green"; label: string }> = [
  { key: "all", label: "Semua" },
  { key: "cash", label: "Konversi Tunai" },
  { key: "voucher", label: "Voucher" },
  { key: "green", label: "Dampak Hijau" },
];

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

  return <div className="role-home">
    <header className="role-home-header">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Badge tone="demo">Katalog reward & dividen · demo</Badge>
        <span className="ui-chip">{rewards.length} reward demo · {consumerName}</span>
      </div>
      <h1>Rewards & <span className="green-text">Saldo Poin</span></h1>
      <p className="ui-muted">Tukarkan poin hasil daur ulang demo menjadi voucher mitra fiktif, konversi saldo demo tercatat di ledger, atau catatan kontribusi hijau.</p>
    </header>

    <section className="hero-deep grid gap-6 rounded-[var(--radius-card)] p-6 sm:p-10 lg:grid-cols-[1.3fr_0.7fr] lg:items-center">
      <div className="grid gap-4">
        <Badge tone="demo">Total saldo poin (demo)</Badge>
        <p className="text-4xl font-bold text-[var(--color-on-dark)] tabular-nums">{new Intl.NumberFormat("id-ID").format(balance)} <span className="text-xl text-[var(--color-accent)]">Poin</span></p>
        <p className="text-[var(--color-muted-on-dark)]">Setara {idr(balance * 25)} alokasi demo (Rp25/poin) · tertunda +{new Intl.NumberFormat("id-ID").format(pending)} poin</p>
        <p className="ui-field-hint">Saldo berasal dari ledger append-only klaim terverifikasi. Tidak ada transfer bank, e-wallet, atau uang tunai nyata.</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => { setReceipt(null); setWithdraw(cashOptions[0] ?? null); }} className="ui-button ui-button-accent" disabled={cashOptions.length === 0}>
            Konversi Saldo (demo) <Icon name="arrow" size={16} />
          </button>
          <button type="button" onClick={() => { setHistoryFilter("all"); setHistoryOpen(true); }} className="ui-button ui-button-ghost text-[var(--color-on-dark)]">
            <Icon name="doc" size={16} /> Riwayat Penukaran
          </button>
        </div>
      </div>
      <div className="relative mx-auto grid size-40 place-items-center rounded-full bg-[conic-gradient(from_200deg,#fde68a,#f59e0b,#d9a122,#fde68a)] shadow-[0_18px_40px_#02150d66]" aria-hidden="true">
        <div className="grid size-28 place-items-center rounded-full bg-[linear-gradient(160deg,#fde68a,#f59e0b)] text-[#7a5200]"><Icon name="leaf" size={40} /></div>
        <span className="ui-badge ui-tone-success absolute -right-2 top-2">Ledger demo</span>
        <span className="ui-badge ui-tone-neutral absolute -left-4 bottom-2">Tanpa biaya</span>
      </div>
    </section>

    <div className="flex flex-wrap gap-2">
      {FILTERS.map((item) => <button key={item.key} type="button" onClick={() => setFilter(item.key)}
        className={`ui-button min-h-9 ${filter === item.key ? "ui-button-primary" : "ui-button-secondary"}`}>{item.label}</button>)}
    </div>

    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {visible.map((reward) => <article key={reward.id} className="ui-card grid gap-4">
        <div className="flex items-center justify-between gap-2">
          <Badge tone={reward.badge === "Terpopuler" ? "demo" : "neutral"}>{reward.badge ?? CATEGORY_LABEL[reward.category]}</Badge>
          <span className="grid size-10 place-items-center rounded-[var(--radius-control)] bg-[var(--color-success-bg)] text-[var(--color-brand)]"><Icon name={CATEGORY_ICON[reward.category]} size={18} /></span>
        </div>
        <h2 className="text-lg">{reward.title}</h2>
        <p className="ui-muted text-sm">{reward.description}</p>
        <div className="mt-auto flex items-center justify-between gap-3">
          <div>
            <p className="ui-field-hint">Biaya</p>
            <p className="flex items-center gap-1 font-heading text-lg font-bold text-[var(--color-brand)] tabular-nums"><Icon name="coins" size={16} /> {reward.points_cost} Poin</p>
          </div>
          <button type="button" onClick={() => { setReceipt(null); setTarget(reward); }} disabled={balance < reward.points_cost}
            className="ui-button ui-button-secondary" title={balance < reward.points_cost ? "Poin tidak cukup" : undefined}>
            Tukar Poin
          </button>
        </div>
      </article>)}
    </div>

    <p className="ui-field-hint flex items-center gap-2">
      <Icon name="shield" size={14} /> Setiap penukaran dicatat atomik di ledger demo (debit poin, tanpa saldo negatif). Bukan sertifikasi resmi dan bukan pembayaran.
    </p>

    <dialog ref={(node) => { if (target && node && !node.open) node.showModal(); if (!target && node?.open) node.close(); }} aria-label="Konfirmasi tukar poin" className="confirm-dialog"
      onClose={() => setTarget(null)} onClick={(event) => { if (event.target === event.currentTarget) setTarget(null); }}>
      {target ? <div className="grid gap-5 p-6 sm:p-8">
        <header className="flex items-start justify-between gap-4">
          <span className="grid size-12 place-items-center rounded-full bg-[#fffbeb] text-[var(--color-accent-end)]"><Icon name={CATEGORY_ICON[target.category]} size={22} /></span>
          <button type="button" onClick={() => setTarget(null)} className="ui-button ui-button-ghost ui-icon-button" aria-label="Tutup dialog"><Icon name="chevron" size={18} className="rotate-90" /></button>
        </header>
        <div className="grid gap-1">
          <h2 className="text-xl">Tukar Poin Hadiah</h2>
          <p className="ui-muted text-sm">Konfirmasi penukaran poin untuk reward demo pilihan Anda.</p>
        </div>
        <div className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4">
          <p className="font-heading font-bold">{target.title}</p>
          <p className="ui-field-hint">{target.description}</p>
        </div>
        <dl className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4 text-sm">
          <div className="flex justify-between gap-4"><dt className="ui-muted">Saldo poin tersedia</dt><dd className="font-semibold tabular-nums">{new Intl.NumberFormat("id-ID").format(balance)} Poin</dd></div>
          <div className="flex justify-between gap-4"><dt className="ui-muted">Biaya penukaran</dt><dd className="font-semibold text-[var(--color-danger)] tabular-nums">−{target.points_cost} Poin</dd></div>
          <div className="flex justify-between gap-4 border-t border-[var(--color-border)] pt-2"><dt className="font-semibold">Sisa poin setelah tukar</dt><dd className="font-heading font-bold text-[var(--color-brand)] tabular-nums">{balance - target.points_cost} Poin</dd></div>
        </dl>
        {receipt ? <Notice tone="success">
          Penukaran berhasil: {receipt.title}. Sisa saldo {receipt.remaining_points} poin.
          {receipt.voucher_code ? <> Kode voucher demo Anda: <strong className="font-mono">{receipt.voucher_code}</strong> (tercatat di riwayat).</> : null}
        </Notice> : null}
        {error ? <p role="alert" className="ui-notice ui-tone-danger">{error}</p> : null}
        <div className="ui-actions">
          <button type="button" onClick={() => setTarget(null)} className="ui-button ui-button-secondary flex-1">Batal</button>
          <button type="button" onClick={() => redeem(target)} disabled={busy} className="ui-button ui-button-primary flex-[2]">
            {busy ? "Memproses…" : receipt ? "Tukar lagi" : `Konfirmasi Tukar · ${target.points_cost} Poin`}
          </button>
        </div>
      </div> : null}
    </dialog>

    <dialog ref={(node) => { if (withdraw && node && !node.open) node.showModal(); if (!withdraw && node?.open) node.close(); }} aria-label="Konversi saldo demo" className="confirm-dialog"
      onClose={() => setWithdraw(null)} onClick={(event) => { if (event.target === event.currentTarget) setWithdraw(null); }}>
      {withdraw ? <div className="grid gap-5 p-6 sm:p-8">
        <header className="flex items-start justify-between gap-4">
          <span className="grid size-12 place-items-center rounded-full bg-[#fffbeb] text-[var(--color-accent-end)]"><Icon name="leaf" size={22} /></span>
          <button type="button" onClick={() => setWithdraw(null)} className="ui-button ui-button-ghost ui-icon-button" aria-label="Tutup dialog"><Icon name="chevron" size={18} className="rotate-90" /></button>
        </header>
        <div className="grid gap-1">
          <h2 className="text-xl">Konversi Saldo (Simulasi Demo)</h2>
          <p className="ui-muted text-sm">Konversi poin menjadi saldo demo tercatat di ledger. Tanpa transfer bank, e-wallet, atau tunai.</p>
        </div>
        <div className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4 text-sm">
          <div className="flex items-center justify-between gap-2"><span className="ui-muted">Saldo tersedia</span><span className="font-semibold tabular-nums">{new Intl.NumberFormat("id-ID").format(balance)} Poin</span></div>
          <div className="flex items-center justify-between gap-2"><span className="ui-muted">Tujuan</span><span className="font-semibold">Saldo demo Cireva (ledger)</span></div>
          <span className="ui-badge ui-tone-success w-fit"><Icon name="check" size={12} /> Tanpa biaya admin · simulasi</span>
        </div>
        <fieldset className="grid gap-2"><legend className="ui-field-label mb-1">Pilih nominal konversi</legend>
          <div className="grid gap-2">
            {cashOptions.map((option) => <label key={option.id}
              className={`cursor-pointer rounded-[var(--radius-control)] border p-4 ${withdraw.id === option.id ? "border-[var(--color-brand)] bg-[var(--color-success-bg)]" : "border-[var(--color-border)]"}`}>
              <input type="radio" name="nominal" className="sr-only" checked={withdraw.id === option.id} onChange={() => { setWithdraw(option); setReceipt(null); }} />
              <span className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-heading text-sm font-bold"><Icon name="coins" size={16} className="text-[var(--color-accent-end)]" /> {option.points_cost} Poin</span>
                <span className="text-sm font-semibold text-[var(--color-brand)] tabular-nums">= {idr(option.points_cost * 25)}</span>
              </span>
            </label>)}
          </div>
        </fieldset>
        <dl className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4 text-sm">
          <div className="flex justify-between gap-4"><dt className="ui-muted">Nilai konversi</dt><dd className="font-semibold tabular-nums">{idr(withdraw.points_cost * 25)}</dd></div>
          <div className="flex justify-between gap-4"><dt className="ui-muted">Biaya admin</dt><dd className="font-semibold">Rp0 (gratis)</dd></div>
          <div className="flex justify-between gap-4 border-t border-[var(--color-border)] pt-2"><dt className="font-semibold">Sisa poin</dt><dd className="font-heading font-bold text-[var(--color-brand)] tabular-nums">{balance - withdraw.points_cost} Poin</dd></div>
        </dl>
        {receipt ? <Notice tone="success">Konversi berhasil: saldo demo +{idr((withdraw.points_cost) * 25)} tercatat. Sisa saldo {receipt.remaining_points} poin. Bukan uang nyata.</Notice> : null}
        {error ? <p role="alert" className="ui-notice ui-tone-danger">{error}</p> : null}
        <div className="ui-actions">
          <button type="button" onClick={() => setWithdraw(null)} className="ui-button ui-button-secondary flex-1">Batal</button>
          <button type="button" onClick={() => redeem(withdraw)} disabled={busy} className="ui-button ui-button-primary flex-[2]">{busy ? "Memproses…" : "Konfirmasi Konversi →"}</button>
        </div>
      </div> : null}
    </dialog>

    <dialog ref={(node) => { if (historyOpen && node && !node.open) node.showModal(); if (!historyOpen && node?.open) node.close(); }} aria-label="Riwayat penukaran" className="confirm-dialog"
      onClose={() => setHistoryOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) setHistoryOpen(false); }}>
      <div className="grid gap-5 p-6 sm:p-8">
        <header className="flex items-start justify-between gap-4">
          <span className="grid size-12 place-items-center rounded-full bg-[var(--color-success-bg)] text-[var(--color-brand)]"><Icon name="doc" size={22} /></span>
          <button type="button" onClick={() => setHistoryOpen(false)} className="ui-button ui-button-ghost ui-icon-button" aria-label="Tutup dialog"><Icon name="chevron" size={18} className="rotate-90" /></button>
        </header>
        <div className="grid gap-1">
          <h2 className="text-xl">Riwayat Penukaran Poin & Saldo</h2>
          <p className="ui-muted text-sm">Pantau konversi saldo demo, kode voucher, dan kontribusi hijau Anda.</p>
        </div>
        <dl className="grid gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-success-bg)] p-4 text-center sm:grid-cols-3">
          <div><dt className="ui-field-hint">Total poin ditukar</dt><dd className="font-heading text-lg font-bold tabular-nums">{new Intl.NumberFormat("id-ID").format(totalRedeemed)} Poin</dd></div>
          <div><dt className="ui-field-hint">Konversi saldo demo</dt><dd className="font-heading text-lg font-bold text-[var(--color-brand)] tabular-nums">{idr(totalCash * 25)}</dd></div>
          <div><dt className="ui-field-hint">Transaksi</dt><dd className="font-heading text-lg font-bold">{history.length} item</dd></div>
        </dl>
        <div className="flex flex-wrap gap-2">
          {HISTORY_FILTERS.map((item) => <button key={item.key} type="button" onClick={() => setHistoryFilter(item.key)}
            className={`ui-button min-h-9 ${historyFilter === item.key ? "ui-button-primary" : "ui-button-secondary"}`}>{item.label}</button>)}
        </div>
        <ul className="grid max-h-80 gap-2 overflow-auto">
          {visibleHistory.length === 0 ? <li className="ui-state"><p className="ui-state-title">Belum ada penukaran</p><p className="ui-muted">Tukarkan poin Anda untuk melihat riwayat di sini.</p></li> : null}
          {visibleHistory.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4">
            <div className="grid gap-1">
              <p className="font-heading text-sm font-bold">{item.title}</p>
              <p className="ui-field-hint">{dateLabel(item.created_at)} WIB{item.voucher_code ? <> · Kode: <span className="font-mono font-semibold">{item.voucher_code}</span></> : null}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-heading text-sm font-bold text-[var(--color-danger)] tabular-nums">−{item.points_debit} Poin</span>
              <Badge tone="success">Berhasil</Badge>
            </div>
          </li>)}
        </ul>
        <div className="ui-actions">
          <button type="button" onClick={() => setHistoryOpen(false)} className="ui-button ui-button-secondary flex-1">Tutup</button>
          <button type="button" onClick={() => { setHistoryOpen(false); setReceipt(null); setTarget(cashOptions[0] ?? rewards[0] ?? null); }} className="ui-button ui-button-primary flex-1">
            <Icon name="coins" size={16} /> Tukar Poin Lagi
          </button>
        </div>
      </div>
    </dialog>
  </div>;
}
