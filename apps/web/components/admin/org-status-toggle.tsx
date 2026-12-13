"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/card";
import { Icon } from "@/components/public/icon";
import { ApiError, claimApi } from "@/lib/claims/client";

export function OrgStatusToggle({ orgId, orgName, active }: { orgId: string; orgName: string; active: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const apply = async () => {
    setBusy(true); setError(null);
    try {
      await claimApi(`/api/v1/admin/organizations/${orgId}/status`, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ active: !active }),
      });
      setConfirm(false);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Layanan sementara tidak tersedia. Coba lagi nanti.");
    } finally { setBusy(false); }
  };

  if (error) return <div className="grid gap-1">
    <p role="alert" className="ui-field-error">{error}</p>
    <button type="button" className="ui-button ui-button-secondary min-h-8 !px-3 !py-1 text-xs" onClick={() => setError(null)}>Tutup</button>
  </div>;

  if (!confirm) return <button type="button" onClick={() => setConfirm(true)}
    className={`ui-button min-h-8 !px-3 !py-1 text-xs ${active ? "ui-button-secondary" : "ui-button-primary"}`}>
    <Icon name={active ? "lock" : "check"} size={14} /> {active ? "Nonaktifkan" : "Aktifkan"}
  </button>;

  return <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-[var(--color-warning)] bg-[var(--color-warning-bg)] p-2">
    <p className="ui-field-hint min-w-0 flex-1">{active ? `Nonaktifkan ${orgName}? Akses katalog/titik/klaim baru akan berhenti.` : `Aktifkan kembali ${orgName}?`}</p>
    <Badge tone={active ? "warning" : "success"}>{active ? "nonaktif" : "aktif"}</Badge>
    <button type="button" onClick={apply} disabled={busy} className={`ui-button min-h-8 !px-3 !py-1 text-xs ${active ? "ui-button-danger" : "ui-button-primary"}`}>{busy ? "Menyimpan…" : "Konfirmasi"}</button>
    <button type="button" onClick={() => setConfirm(false)} disabled={busy} className="ui-button ui-button-ghost min-h-8 !px-3 !py-1 text-xs">Batal</button>
  </div>;
}