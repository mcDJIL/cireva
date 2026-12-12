import type { Database } from "../db/types.ts";
type Tone = "neutral" | "success" | "warning" | "danger";
type StatusLabel = { label: string; tone: Tone };
export type ClaimStatus = Database["public"]["Enums"]["claim_status"];
export type BatchStatus = Database["public"]["Enums"]["batch_status"];
export const CLAIM_LABELS = {
 SCANNED: { label: "Foto tersimpan", tone: "neutral" },
 AWAITING_CONFIRMATION: { label: "Konfirmasi produk", tone: "neutral" },
 REVIEW_REQUIRED: { label: "Perlu tinjauan", tone: "warning" },
 READY_FOR_DROPOFF: { label: "Siap disetor · poin tertunda", tone: "warning" },
 COLLECTED: { label: "Diterima mitra · poin final", tone: "success" },
 IN_TRANSIT: { label: "Dalam pengiriman", tone: "neutral" },
 RECEIVED_BY_PROCESSOR: { label: "Diterima pengolah", tone: "neutral" },
 PROCESSING_COMPLETED: { label: "Pengolahan batch selesai sebagian / ada selisih", tone: "neutral" },
 RECOVERED: { label: "Pemulihan dikonfirmasi", tone: "success" },
 NOT_RECOVERED: { label: "Tidak dipulihkan", tone: "warning" },
 REJECTED: { label: "Ditolak", tone: "danger" },
 EXPIRED: { label: "Klaim kedaluwarsa", tone: "neutral" },
} satisfies Record<ClaimStatus, StatusLabel>;
export const BATCH_LABELS = {
 OPEN: { label: "Persiapan", tone: "neutral" },
 IN_TRANSIT: { label: "Dalam pengiriman", tone: "neutral" },
 RECEIVED: { label: "Diterima pengolah", tone: "neutral" },
 RECOVERED: { label: "Pulih", tone: "success" },
 PARTIALLY_RECOVERED: { label: "Pulih sebagian", tone: "warning" },
 NOT_RECOVERED: { label: "Tidak pulih", tone: "warning" },
} satisfies Record<BatchStatus, StatusLabel>;
