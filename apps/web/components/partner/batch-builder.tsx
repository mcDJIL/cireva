"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { EmptyState } from "@/components/ui/states";
import { ApiError, claimApi } from "@/lib/claims/client";
import { MATERIAL_LABEL, grams, wib } from "./labels";
import type { PartnerReceipt } from "@/lib/partner/service";

type BatchReceipt = { batch_id: string; status: "OPEN"; item_count: number; collected_weight_g: number; is_demo: true };

export function BatchBuilder({ available }: { available: PartnerReceipt[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<BatchReceipt | null>(null);

  // One batch = one brand + one material category (P0 invariant).
  const groups = useMemo(() => {
    const map = new Map<string, { brand: string; material: string; rows: PartnerReceipt[] }>();
    for (const row of available) {
      const key = `${row.brand_id}:${row.material_category}`;
      const group = map.get(key) ?? { brand: row.brand_name, material: row.material_category ?? "UNKNOWN", rows: [] };
      group.rows.push(row);
      map.set(key, group);
    }
    return [...map.values()];
  }, [available]);

  const selectedRows = available.filter((row) => selected.has(row.claim_id));
  const selectedGroups = new Set(selectedRows.map((row) => `${row.brand_id}:${row.material_category}`));
  const allMaterial = new Set(selectedRows.map((row) => row.material_category ?? "UNKNOWN"));
  const allBrand = new Set(selectedRows.map((row) => row.brand_id));
  const totalGrams = selectedRows.reduce((sum, row) => sum + (row.measured_weight_g ?? 0), 0);
  const valid = selectedRows.length > 0 && selectedGroups.size === 1 && allMaterial.size === 1 && allBrand.size === 1;

  const toggle = (id: string) => setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const toggleGroup = (rows: PartnerReceipt[], on: boolean) => setSelected((current) => {
    const next = new Set(current);
    for (const row of rows) { if (on) next.add(row.claim_id); else next.delete(row.claim_id); }
    return next;
  });

  const submit = async () => {
    if (!valid) { setError("Pilih item dari satu brand dan satu kategori material."); return; }
    setBusy(true); setError(null);
    try {
      const data = await claimApi<BatchReceipt>("/api/v1/partner/batches", {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ claim_ids: [...selected] }),
      });
      setReceipt(data);
      setSelected(new Set());
      router.refresh();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti.");
    } finally { setBusy(false); }
  };

  if (available.length === 0) {
    return <EmptyState title="Belum ada setoran siap batch"
      description="Item muncul di sini setelah Anda menerima setoran fisik dan item belum masuk batch mana pun." />;
  }

  return <div className="grid gap-4">
    {receipt ? <div className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-heading text-sm font-bold">Batch dibuat</p>
        <Badge tone="neutral">OPEN · siap dikirim</Badge>
      </div>
      <p className="ui-field-hint">#{receipt.batch_id.slice(0, 8)} · {receipt.item_count} unit · {grams(receipt.collected_weight_g)}. Kirim batch dari tab Batch Kemasan setelah siap.</p>
    </div> : null}

    {error ? <p role="alert" className="ui-notice ui-tone-danger">{error}</p> : null}

    <div className="grid gap-4">
      {groups.map((group) => {
        const key = `${group.brand}:${group.material}`;
        return <fieldset key={key} className="grid gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] p-3">
          <legend className="px-1 font-heading text-sm font-bold">{group.brand} · {MATERIAL_LABEL[group.material] ?? group.material}</legend>
          <div className="flex items-center justify-between gap-2">
            <p className="ui-field-hint">{group.rows.length} item siap batch</p>
            <div className="ui-actions">
              <button type="button" className="ui-button ui-button-ghost min-h-8 !px-3 !py-1 text-xs" onClick={() => toggleGroup(group.rows, true)}>Pilih semua</button>
              <button type="button" className="ui-button ui-button-ghost min-h-8 !px-3 !py-1 text-xs" onClick={() => toggleGroup(group.rows, false)}>Kosongkan</button>
            </div>
          </div>
          <ul className="grid gap-1">
            {group.rows.map((row) => <li key={row.claim_id}>
              <label className="flex items-center gap-3 rounded-[var(--radius-control)] p-2 text-sm hover:bg-[var(--color-surface-subtle)]">
                <input type="checkbox" className="size-4" checked={selected.has(row.claim_id)} onChange={() => toggle(row.claim_id)} />
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{row.product_name}</span>
                  <span className="ui-field-hint block">{row.sku} · {grams(row.measured_weight_g)} · diterima {wib(row.verified_at)} WIB</span>
                </span>
              </label>
            </li>)}
          </ul>
        </fieldset>;
      })}
    </div>

    <div className="grid gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-heading text-sm font-bold">Ringkasan batch</p>
        <Badge tone={valid ? "success" : "warning"}>{selectedRows.length} item · {grams(totalGrams)}</Badge>
      </div>
      {selectedRows.length > 0 && !valid ? <p className="ui-field-hint text-[var(--color-warning)]">Satu batch hanya boleh berisi satu brand dan satu kategori material. Persempit pilihan.</p> : null}
      <p className="ui-field-hint flex items-start gap-2"><Icon name="recycle" size={15} className="mt-0.5 flex-none text-[var(--color-brand)]" /> Batch diproses oleh organisasi Anda sendiri pada halaman Pengolahan & Recovery; tidak perlu memilih pengolah lain.</p>
      <button type="button" className="ui-button ui-button-primary w-fit" onClick={submit} disabled={busy || !valid}>
        {busy ? <><span className="ui-spinner" aria-hidden="true" /> Membuat…</> : <><Icon name="box" size={16} /> Buat batch dari {selectedRows.length} item</>}
      </button>
    </div>
  </div>;
}