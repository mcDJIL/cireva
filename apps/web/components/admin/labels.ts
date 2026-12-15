import type { ClaimStatus, BatchStatus } from "@/lib/ui/status";

export const CLAIM_STATUS_TONE: Record<ClaimStatus, "neutral" | "success" | "warning" | "danger"> = {
  SCANNED: "neutral", AWAITING_CONFIRMATION: "neutral", REVIEW_REQUIRED: "warning", READY_FOR_DROPOFF: "warning",
  COLLECTED: "success", IN_TRANSIT: "neutral", RECEIVED_BY_PROCESSOR: "neutral", PROCESSING_COMPLETED: "neutral",
  RECOVERED: "success", NOT_RECOVERED: "warning", REJECTED: "danger", EXPIRED: "neutral",
};

export const AUDIT_ENTITY_LABEL: Record<string, string> = { claim: "Klaim", batch: "Batch", campaign: "Kampanye", organization: "Organisasi" };
export const AUDIT_ACTION_LABEL: Record<string, string> = {
  CLAIM_ACCEPTED: "Klaim diterima mitra", CLAIM_REJECTED: "Klaim ditolak mitra",
  accept_claim: "Penerimaan fisik", reject_claim: "Penolakan fisik",
  create_batch: "Batch dibuat", dispatch_batch: "Batch dikirim", receive_batch: "Batch diterima pengolah", record_outcome: "Hasil pemulihan",
  append_rate: "Tarif baru", fund_demo_campaign: "Pendanaan kampanye", SET_ORG_ACTIVE: "Status organisasi diubah",
};

export function decisionLabel(decision: string | null): string {
  return decision === "SUGGEST" ? "Saran model" : decision === "REVIEW" ? "Perlu tinjauan" : decision === "APPROVE" ? "Disetujui manual" : decision === "REJECT" ? "Ditolak manual" : "Tanpa hasil";
}

export function statusLabel(status: BatchStatus): string {
  return status === "OPEN" ? "Persiapan" : status === "IN_TRANSIT" ? "Dalam pengiriman" : status === "RECEIVED" ? "Diterima pengolah"
    : status === "RECOVERED" ? "Pulih" : status === "PARTIALLY_RECOVERED" ? "Pulih sebagian" : "Tidak pulih";
}