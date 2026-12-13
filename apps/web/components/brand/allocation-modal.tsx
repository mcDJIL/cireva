"use client";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { TextField, FormField, Input } from "@/components/ui/form-field";
import { ApiError, claimApi } from "@/lib/claims/client";
import { Icon } from "@/components/public/icon";

type CampaignView = { id: string; name: string; status: string; funded_rp: number; committed_rp: number; available_rp: number; version: number };
type ProductView = { id: string; name: string; sku: string; material_category: string };
type RateView = { id: string; product_id: string; version: number; points_award: number; consumer_cost_rp: number; partner_fee_rp: number; processor_fee_rp: number; platform_fee_rp: number; effective_at: string; ends_at: string | null };

const MAX_AMOUNT = 2_147_483_647;
const id = "id-ID";
const rupiah = (value: number) => new Intl.NumberFormat(id, { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const MATERIAL_LABELS: Record<string, string> = { GLASS: "Kaca", PET: "PET", HDPE: "HDPE", PP: "PP", PMMA: "Akrilik (PMMA)", ALUMINIUM: "Aluminium", MIXED: "Campuran", UNKNOWN: "Belum teridentifikasi" };
const COMMAND_ERRORS: Record<string, string> = {
  VERSION_CONFLICT: "Tarif sudah diubah sebelum tersimpan. Buka ulang modal untuk memuat versi terbaru.",
  RATE_UNAVAILABLE: "Tarif program tidak tersedia untuk produk ini.",
  RATE_LIMITED: "Terlalu banyak permintaan. Coba lagi nanti.",
  VALIDATION_ERROR: "Periksa kembali nilai yang diisi (bilangan bulat non-negatif).",
};

function commandError(error: unknown) {
  if (error instanceof ApiError) return COMMAND_ERRORS[error.code] ?? error.message;
  return "Layanan sementara tidak tersedia. Coba lagi nanti.";
}

function tomorrowWibDate() {
  const shifted = new Date(Date.now() + 7 * 3_600_000);
  return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate() + 1)).toISOString().slice(0, 10);
}

function parseAmount(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 && parsed <= MAX_AMOUNT ? parsed : null;
}

function latestRatePerProduct(rates: RateView[]) {
  const current = new Map<string, RateView>();
  for (const rate of rates) {
    const existing = current.get(rate.product_id);
    if (!existing || rate.version > existing.version) current.set(rate.product_id, rate);
  }
  return current;
}

export function AllocationModal({ campaigns, products }: { campaigns: CampaignView[] | null; products: ProductView[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [campaignList, setCampaignList] = useState<CampaignView[] | null>(campaigns);
  const [campaignId, setCampaignId] = useState<string | null>(campaigns?.[0]?.id ?? null);
  const [rates, setRates] = useState<RateView[] | null>(null);
  const [ratesError, setRatesError] = useState<string | null>(null);
  const [fundingAmount, setFundingAmount] = useState("");
  const [fundingBusy, setFundingBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [editingProduct, setEditingProduct] = useState<string | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const dialogId = useId();
  const titleId = `${dialogId}-title`;

  const selected = campaignList?.find((campaign) => campaign.id === campaignId) ?? null;

  const loadRates = async (targetId: string) => {
    setRates(null);
    setRatesError(null);
    try {
      const data = await claimApi<{ items: RateView[] }>(`/api/v1/brand/campaigns/${targetId}/rates?limit=50`);
      setRates(data.items);
    } catch (error) {
      setRatesError(commandError(error));
    }
  };

  const refreshCampaigns = async () => {
    try {
      const data = await claimApi<{ items: CampaignView[] }>("/api/v1/brand/campaigns?limit=10");
      setCampaignList(data.items);
      const nextId = data.items.some((campaign) => campaign.id === campaignId) ? campaignId : data.items[0]?.id ?? null;
      setCampaignId(nextId);
      if (nextId) void loadRates(nextId);
    } catch {
      setCampaignList(null);
    }
  };

  const openDialog = () => {
    dialog.current?.showModal();
    if (campaignId) void loadRates(campaignId);
  };

  const close = () => dialog.current?.close();

  const submitFunding = async () => {
    if (!selected) return;
    const amount = parseAmount(fundingAmount);
    if (amount === null || amount <= 0) {
      setNotice({ tone: "danger", text: "Masukkan nominal bilangan bulat lebih dari nol." });
      return;
    }
    setFundingBusy(true);
    setNotice(null);
    try {
      await claimApi(`/api/v1/brand/campaigns/${selected.id}/demo-funding`, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ amount_rp: amount }),
      });
      setNotice({ tone: "success", text: `Pendanaan demo ${rupiah(amount)} tercatat di ledger kampanye.` });
      setFundingAmount("");
      await refreshCampaigns();
    } catch (error) {
      setNotice({ tone: "danger", text: commandError(error) });
    } finally {
      setFundingBusy(false);
    }
  };

  const submitRate = async (product: ProductView, form: HTMLFormElement) => {
    if (!selected) return;
    const data = new FormData(form);
    const value = (key: string) => parseAmount(String(data.get(key) ?? ""));
    const points = value("points_award"), consumer = value("consumer_cost_rp"), partner = value("partner_fee_rp"), processor = value("processor_fee_rp"), platform = value("platform_fee_rp");
    const effectiveDate = String(data.get("effective_date") ?? "");
    if ([points, consumer, partner, processor, platform].some((item) => item === null) || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
      setNotice({ tone: "danger", text: "Periksa kembali nilai tarif dan tanggal efektif." });
      return;
    }
    const expected = rates?.filter((rate) => rate.product_id === product.id).reduce((max, rate) => Math.max(max, rate.version), 0) ?? 0;
    setEditBusy(true);
    setNotice(null);
    try {
      await claimApi(`/api/v1/brand/campaigns/${selected.id}/rates`, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({
          product_id: product.id, expected_version: expected, points_award: points, consumer_cost_rp: consumer,
          partner_fee_rp: partner, processor_fee_rp: processor, platform_fee_rp: platform, effective_at: `${effectiveDate}T00:00:00+07:00`,
        }),
      });
      setNotice({ tone: "success", text: `Tarif ${product.name} diperbarui; berlaku ${effectiveDate} (versi baru, tarif lama tidak berubah).` });
      setEditingProduct(null);
      await loadRates(selected.id);
      await refreshCampaigns();
    } catch (error) {
      setNotice({ tone: "danger", text: commandError(error) });
    } finally {
      setEditBusy(false);
    }
  };

  const currentRates = rates ? latestRatePerProduct(rates) : null;
  const usedShare = selected && selected.funded_rp > 0 ? Math.min(100, Math.round((selected.committed_rp / selected.funded_rp) * 100)) : 0;

  return <>
    <button type="button" ref={trigger} onClick={openDialog}
      className="ui-button ui-button-secondary ui-full-width" aria-haspopup="dialog">
      <Icon name="coins" size={16} /> Kelola Alokasi Insentif
    </button>
    <dialog ref={dialog} className="brand-modal" aria-labelledby={titleId} aria-modal="true"
      onClose={() => { setNotice(null); setEditingProduct(null); if (trigger.current?.getClientRects().length) trigger.current.focus(); }}
      onKeyDown={(event) => {
        if (event.key === "Escape") { event.preventDefault(); close(); return; }
        if (event.key !== "Tab" || event.ctrlKey || event.altKey || event.metaKey) return;
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')).filter((node) => node.getClientRects().length);
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }}
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("a[href]")) close();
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
              <h2 id={titleId} className="text-lg">Kelola Alokasi Insentif</h2>
              <p className="ui-field-hint">Atur pendanaan demo dan tarif poin kemasan aktif. Semua nilai bersifat simulasi.</p>
            </div>
          </div>
          <Button variant="ghost" onClick={close} aria-label="Tutup modal"><Icon name="chevron" size={16} style={{ transform: "rotate(-90deg)" }} /></Button>
        </div>

        {campaignList === null ? <div className="ui-state" role="alert">
          <p className="ui-state-title">Data kampanye belum dapat dimuat</p>
          <p className="ui-muted">Periksa kembali akses brand Anda, lalu buka modal ini lagi.</p>
          <div><Button variant="secondary" onClick={() => { void refreshCampaigns(); }}>Coba muat ulang</Button></div>
        </div> : campaignList.length === 0 ? <div className="ui-state">
          <p className="ui-state-title">Belum ada kampanye</p>
          <p className="ui-muted">Buat kampanye dan tarif terlebih dahulu melalui provisioning demo untuk mulai mengalokasikan insentif.</p>
        </div> : <>
          {campaignList.length > 1 ? <FormField id="brand-modal-campaign" label="Kampanye">
            <select id="brand-modal-campaign" className="ui-control" value={campaignId ?? ""} onChange={(event) => { setCampaignId(event.target.value); setEditingProduct(null); setNotice(null); void loadRates(event.target.value); }}>
              {campaignList.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name} ({campaign.status})</option>)}
            </select>
          </FormField> : null}

          {selected ? <div className="grid gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-heading text-sm font-bold">Sisa Dana: <span className="text-[var(--color-brand)]">{rupiah(selected.available_rp)}</span></p>
              <p className="ui-field-hint">Plafon: <span className="font-semibold">{rupiah(selected.funded_rp)}</span></p>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-border)]" role="presentation">
              <div className="h-full rounded-full bg-[linear-gradient(90deg,var(--color-brand),var(--color-accent-end))]" style={{ width: `${usedShare}%` }} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge tone={usedShare >= 100 ? "danger" : "success"}>{usedShare}% Terpakai</Badge>
              <p className="ui-field-hint">Status kampanye: {selected.status}</p>
            </div>
          </div> : null}

          {selected ? <section className="grid gap-3" aria-label="Pendanaan demo">
            <div className="grid gap-1">
              <h3 className="font-heading text-sm font-bold tracking-wide uppercase">Nominal Penambahan Plafon</h3>
              <p className="ui-field-hint">Dicatat sebagai pendanaan demo (DEMO_FUNDING) di ledger kampanye — bukan transfer atau escrow nyata.</p>
            </div>
            <Input name="funding_amount" inputMode="numeric" placeholder="Rp 5.000.000" value={fundingAmount}
              onChange={(event) => setFundingAmount(event.target.value.replace(/[^\d]/g, ""))} aria-label="Nominal pendanaan dalam rupiah" />
            <div className="ui-actions">
              {["2500000", "5000000", "10000000"].map((preset) => <button key={preset} type="button" className="ui-button ui-button-secondary min-h-9"
                onClick={() => setFundingAmount(preset)}>+Rp {new Intl.NumberFormat(id).format(Number(preset) / 1_000_000)} Jt</button>)}
            </div>
            <div className="flex justify-end">
              <Button variant="primary" loading={fundingBusy} loadingLabel="Menyimpan…" onClick={() => { void submitFunding(); }}>Tambah Pendanaan</Button>
            </div>
          </section> : null}

          <section className="grid gap-3" aria-label="Tarif insentif per produk">
            <div className="grid gap-1">
              <h3 className="font-heading text-sm font-bold tracking-wide uppercase">Tarif Insentif per Produk Kemasan</h3>
              <p className="ui-field-hint">Poin yang diterima konsumen setelah verifikasi fisik mitra. Versi tarif baru tidak mengubah transaksi lama.</p>
            </div>
            {ratesError ? <p role="alert" className="ui-notice ui-tone-danger">{ratesError}</p> : null}
            {!rates && !ratesError ? <span className="ui-skeleton !my-2 !h-16 !w-full" aria-hidden="true" /> : null}
            {rates && products.length === 0 ? <p className="ui-field-hint">Belum ada produk pada brand Anda.</p> : null}
            {rates && currentRates ? products.map((product) => {
              const rate = currentRates.get(product.id) ?? null;
              const editing = editingProduct === product.id;
              return <div key={product.id} className="grid gap-3 rounded-[var(--radius-control)] border border-[var(--color-border)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="grid gap-0.5">
                    <p className="font-heading text-sm font-bold">{product.name} <span className="ui-field-hint font-normal">({MATERIAL_LABELS[product.material_category] ?? product.material_category} · {product.sku})</span></p>
                    <p className="ui-field-hint">{rate ? `Versi ${rate.version}${new Date(rate.effective_at) > new Date() ? " · menunggu efektif" : " · berlaku"}` : "Belum ada tarif"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {rate ? <Badge tone="demo">+{rate.points_award} Poin (≈{rupiah(rate.consumer_cost_rp)})</Badge> : <Badge tone="warning">Tanpa tarif</Badge>}
                    <Button variant="ghost" aria-label={editing ? "Batal ubah tarif" : `Ubah tarif ${product.name}`} onClick={() => { setEditingProduct(editing ? null : product.id); setNotice(null); }}>
                      <Icon name="doc" size={14} />
                    </Button>
                  </div>
                </div>
                {editing ? <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); void submitRate(product, event.currentTarget); }}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <TextField id={`rate-points-${product.id.slice(0, 8)}`} name="points_award" label="Poin konsumen" inputMode="numeric" defaultValue={rate?.points_award ?? 40} required />
                    <TextField id={`rate-consumer-${product.id.slice(0, 8)}`} name="consumer_cost_rp" label="Biaya program konsumen (Rp)" inputMode="numeric" defaultValue={rate?.consumer_cost_rp ?? 400} required />
                    <TextField id={`rate-partner-${product.id.slice(0, 8)}`} name="partner_fee_rp" label="Komisi mitra (Rp)" inputMode="numeric" defaultValue={rate?.partner_fee_rp ?? 300} required />
                    <TextField id={`rate-processor-${product.id.slice(0, 8)}`} name="processor_fee_rp" label="Cadangan pengolah (Rp)" inputMode="numeric" defaultValue={rate?.processor_fee_rp ?? 200} required />
                    <TextField id={`rate-platform-${product.id.slice(0, 8)}`} name="platform_fee_rp" label="Biaya platform (Rp)" inputMode="numeric" defaultValue={rate?.platform_fee_rp ?? 100} required />
                    <TextField id={`rate-effective-${product.id.slice(0, 8)}`} name="effective_date" label="Tanggal efektif (WIB)" type="date" min={tomorrowWibDate()} defaultValue={tomorrowWibDate()} required />
                  </div>
                  <div className="ui-actions justify-end">
                    <Button variant="ghost" onClick={() => setEditingProduct(null)}>Batal</Button>
                    <Button variant="primary" type="submit" loading={editBusy} loadingLabel="Menyimpan…">Simpan Tarif</Button>
                  </div>
                </form> : null}
              </div>;
            }) : null}
          </section>

          {notice ? <p role="status" className={`ui-notice ${notice.tone === "success" ? "ui-tone-success" : "ui-tone-danger"}`}>{notice.text}</p> : null}

          <div className="flex justify-end border-t border-[var(--color-border)] pt-4">
            <Button variant="secondary" onClick={close}>Tutup</Button>
          </div>
        </>}
      </div>
    </dialog>
  </>;
}
