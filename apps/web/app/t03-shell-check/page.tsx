import type { Metadata } from "next";
import { DashboardShell } from "@/components/shell/dashboard-shell";
import { Card } from "@/components/ui/card";
import { TextField, SelectField } from "@/components/ui/form-field";
import { MetricCard, DataTable } from "@/components/ui/states";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/status-chip";

export const metadata: Metadata = {
  title: "Pemeriksaan UI Shell",
  robots: { index: false, follow: false },
};

/** QA preview for the shared shell/components. Static synthetic props only; no business or auth data. */
export default function ShellCheckPage() {
  return <DashboardShell workspace="brand" viewer={{ displayName: "Pratinjau komponen dengan nama sangat panjang", roles: ["BRAND"] }}>
    <div className="ui-stack"><h1>Pemeriksaan komponen · tanpa data bisnis</h1>
      <Card><TextField id="check-input" name="check-input" label="Label panjang untuk pemeriksaan responsif" hint="Petunjuk komponen" error="Contoh keadaan validasi komponen" />
        <SelectField id="check-select" label="Pilih keadaan"><option>Belum dipilih</option></SelectField></Card>
      <div className="ui-actions"><Button loading loadingLabel="Memproses">Kirim</Button><Button disabled>Nonaktif</Button><StatusChip status="READY_FOR_DROPOFF" /><StatusChip kind="batch" status="PARTIALLY_RECOVERED" /></div>
      <MetricCard label="Keadaan kosong" scope="Pratinjau, tanpa angka" state="empty" message="Belum ada catatan untuk ditampilkan." />
      <MetricCard label="Keadaan pemuatan" scope="Pratinjau komponen" state="loading" />
      <MetricCard label="Keadaan galat" scope="Pratinjau komponen" state="error" message="Data tidak dapat dimuat." />
      <DataTable caption="Tabel kosong untuk pemeriksaan"><thead><tr><th>Kolom dengan judul panjang</th><th>Keterangan</th></tr></thead><tbody><tr><td colSpan={2}>Belum ada catatan.</td></tr></tbody></DataTable>
    </div>
  </DashboardShell>;
}

export const instant = false;
