"use client";
import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Input } from "@/components/ui/form-field";
import { ApiError, claimApi } from "@/lib/claims/client";
import { Icon } from "@/components/public/icon";

type CampaignView = { id: string; name: string; status: string; funded_rp: number; committed_rp: number; available_rp: number };

const MAX_AMOUNT = 2_147_483_647;
const locale = "id-ID";
const rupiah = (value: number) => new Intl.NumberFormat(locale, { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const compact = (value: number) => new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(value);

function parseAmount(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= MAX_AMOUNT ? parsed : null;
}

export function TopUpModal({ campaigns }: { campaigns: CampaignView[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const dialogId = useId();
  const titleId = `${dialogId}-title`;
  const [campaignId, setCampaignId] = useState(campaigns[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  const selected = campaigns.find((campaign) => campaign.id === campaignId) ?? campaigns[0] ?? null;
  const parsed = parseAmount(amount);
  const balanceAfter = selected && parsed !== null ? selected.available_rp + parsed : null;

  const close = () => dialog.current?.close();

  const submit = async () => {
    if (!selected) return;
    if (parsed === null) {
      setNotice({ tone: "danger", text: "Masukkan nominal bilangan bulat lebih dari nol (maksimum Rp2.147.483.647)." });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await claimApi(`/api/v1/brand/campaigns/${selected.id}/demo-funding`, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ amount_rp: parsed }),
      });
      setNotice({ tone: "success", text: `Pendanaan demo ${rupiah(parsed)} untuk ${selected.name} tercatat di ledger.` });
      setAmount("");
      router.refresh();
    } catch (error) {
      setNotice({ tone: "danger", text: error instanceof ApiError ? error.message : "Layanan sementara tidak tersedia. Coba lagi nanti." });
    } finally {
      setBusy(false);
    }
  };

  return <>
    <button type="button" ref={trigger} onClick={() => { dialog.current?.showModal(); setNotice(null); }}
      className="ui-button ui-button-primary ui-full-width" aria-haspopup="dialog">
      <Icon name="coins" size={16} /> Top-Up Dana Alokasi
    </button>
    <dialog ref={dialog} className="brand-modal" aria-labelledby={titleId} aria-modal="true"
      onClose={() => { setNotice(null); if (trigger.current?.getClientRects().length) trigger.current.focus(); }}
      onKeyDown={(event) => {
        if (event.key === "Escape") { event.preventDefault(); close(); return; }
        if (event.key !== "Tab" || event.ctrlKey || event.altKey || event.metaKey) return;
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')).filter((node) => node.getClientRects().length);
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const rect = event.currentTarget.getBoundingClientRect();
          if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY < rect.bottom) close();
        }
      }}>
      <div className="grid gap-5 p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid size-10 flex-none place-items-center rounded-[var(--radius-control)] bg-[var(--color-success-bg)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="coins" size={18} /></span>
            <div className="grid gap-1">
              <h2 id={titleId} className="text-lg">Top-Up Dana Alokasi</h2>
              <p className="ui-field-hint">Tambah plafon dana insentif untuk kampanye kemasan aktif.</p>
            </div>
          </div>
          <Button variant="ghost" onClick={close} aria-label="Tutup modal"><Icon name="chevron" size={16} style={{ transform: "rotate(-90deg)" }} /></Button>
        </div>

        {campaigns.length === 0 ? <div className="ui-state">
          <p className="ui-state-title">Belum ada kampanye</p>
          <p className="ui-muted">Pendanaan demo membutuhkan kampanye aktif pada brand Anda.</p>
        </div> : <>
          <div className="grid grid-cols-1 gap-4 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4 sm:grid-cols-2">
            <div className="grid gap-0.5 sm:border-r sm:border-[var(--color-border)]">
              <p className="text-xs font-semibold tracking-[.12em] text-[var(--color-muted)] uppercase">Sisa Dana Aktif</p>
              <p className="font-heading text-xl font-extrabold tabular-nums text-[var(--color-brand)]">{selected ? rupiah(selected.available_rp) : "—"}</p>
            </div>
            <div className="grid gap-0.5">
              <p className="text-xs font-semibold tracking-[.12em] text-[var(--color-muted)] uppercase">Plafon Saat Ini</p>
              <p className="font-heading text-xl font-extrabold tabular-nums">{selected ? rupiah(selected.funded_rp) : "—"}</p>
            </div>
          </div>

          <div className="grid gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-heading text-sm font-bold tracking-wide uppercase">Nominal Top-Up</p>
              <p className="ui-field-hint">Bilangan bulat, maksimum Rp2.147.483.647</p>
            </div>
            <Input name="topup_amount" inputMode="numeric" placeholder="Rp 5.000.000" value={amount}
              onChange={(event) => setAmount(event.target.value.replace(/[^\d]/g, ""))} aria-label="Nominal top-up dalam rupiah" />
            <div className="grid grid-cols-3 gap-2">
              {["2500000", "5000000", "10000000"].map((preset) => <button key={preset} type="button"
                aria-pressed={amount === preset}
                className={`ui-button min-h-11 ${amount === preset ? "ui-button-primary" : "ui-button-secondary"}`}
                onClick={() => setAmount(preset)}>Rp {compact(Number(preset))}</button>)}
            </div>
          </div>

          <div className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4">
            <p className="text-xs font-semibold tracking-[.12em] text-[var(--color-muted)] uppercase">Target Alokasi</p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select className="ui-control max-w-72 flex-1" value={campaignId} onChange={(event) => setCampaignId(event.target.value)} aria-label="Kampanye tujuan pendanaan">
                {campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}
              </select>
              {selected ? <Badge tone={selected.status === "ACTIVE" ? "success" : "neutral"}>{selected.status === "ACTIVE" ? "Aktif" : selected.status}</Badge> : null}
            </div>
          </div>

          <div className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] p-4">
            <p className="text-xs font-semibold tracking-[.12em] text-[var(--color-muted)] uppercase">Metode Pendanaan</p>
            <p className="flex items-center gap-2 font-heading text-sm font-bold"><Icon name="doc" size={16} className="text-[var(--color-brand)]" /> Catatan ledger demo (DEMO_FUNDING)</p>
            <p className="ui-field-hint">Demo ini tidak menerima transfer bank, VA, atau e-wallet; dana hanya tercatat di ledger kampanye.</p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-[#10b98155] bg-[var(--color-success-bg)] p-4" aria-live="polite">
            <p className="text-sm">Saldo setelah top-up: <strong className="font-heading">{balanceAfter !== null ? rupiah(balanceAfter) : "—"}</strong></p>
            {selected ? <Badge tone="demo">Simulasi</Badge> : null}
          </div>

          {notice ? <p role="status" className={`ui-notice ${notice.tone === "success" ? "ui-tone-success" : "ui-tone-danger"}`}>{notice.text}</p> : null}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
            <Button variant="secondary" onClick={close}>Batal</Button>
            <Button variant="primary" loading={busy} loadingLabel="Memproses…" disabled={!selected} onClick={() => { void submit(); }}>
              Konfirmasi Top-Up
            </Button>
          </div>
        </>}
      </div>
    </dialog>
  </>;
}
