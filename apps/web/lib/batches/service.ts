import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../db/types.ts";
import { ClaimError, throwDatabaseError } from "../claims/errors.ts";
import { unwrapClaimRpc } from "../claims/qr.ts";
import { normalizeClaimImage, MAX_IMAGE_BYTES } from "../claims/image.ts";
import { claimListSchema, encodeClaimCursor } from "../claims/validation.ts";
import type { EvidenceStorage } from "../claims/service.ts";

const grams = z.number().int().min(0).max(2_147_483_647);
const total = z.number().int().nonnegative();
const reason = z.string().trim().min(1).max(240).optional();
export const createBatchSchema = z.object({ claim_ids: z.array(z.uuid()).min(1).max(100).refine((ids) => new Set(ids).size === ids.length) }).strict();
export const dispatchBatchSchema = z.object({}).strict();
export const receiveBatchSchema = z.object({ received_weight_g: grams.positive(), evidence_id: z.uuid(), reason }).strict();
export const outcomeSchema = z.object({ recovered_weight_g: grams, residual_weight_g: grams, evidence_id: z.uuid(), reason }).strict();
export const batchListSchema = z.object({ limit: claimListSchema.shape.limit, cursor: claimListSchema.shape.cursor }).strict();
const status = z.enum(["OPEN", "IN_TRANSIT", "RECEIVED", "RECOVERED", "PARTIALLY_RECOVERED", "NOT_RECOVERED"]);
const base = z.object({ batch_id: z.uuid(), is_demo: z.literal(true) });
const commandReceipt = z.union([
  base.extend({ status: z.enum(["OPEN", "IN_TRANSIT"]), item_count: total, collected_weight_g: total }).strict(),
  base.extend({ status: z.literal("RECEIVED"), collected_weight_g: total, received_weight_g: grams.positive() }).strict(),
  base.extend({ status: z.enum(["RECOVERED", "PARTIALLY_RECOVERED", "NOT_RECOVERED"]), received_weight_g: grams.positive(), recovered_weight_g: grams,
    residual_weight_g: grams, processor_earned_rp: total, processor_unearned_released_rp: total }).strict(),
]);
const summary = base.extend({ status, brand_id: z.uuid(), partner_id: z.uuid(), processor_id: z.uuid(), material_category: z.string(),
  created_at: z.iso.datetime({ offset: true }), collected_weight_g: total, item_count: total }).strict();
const detail = summary.omit({ item_count: true }).extend({
  received_weight_g: grams.nullable(), recovered_weight_g: grams.nullable(), residual_weight_g: grams.nullable(),
  items: z.array(z.object({ claim_id: z.uuid(), sku: z.string(), status: z.string(), measured_weight_g: grams.positive() }).strict()).max(100),
  events: z.array(z.object({ id: z.uuid(), event_type: z.enum(["RECEIPT", "OUTCOME"]), received_weight_g: grams.nullable(), recovered_weight_g: grams.nullable(),
    residual_weight_g: grams.nullable(), evidence_id: z.uuid(), recorded_at: z.iso.datetime({ offset: true }) }).strict()).max(2),
}).strict();
type Db = SupabaseClient<Database>;

export async function consumeBatchSlot(db: Db, operation: "batch_read" | "recovery_upload") {
  const { data, error } = await db.rpc("consume_batch_request_slot", { p_operation: operation });
  if (error) throwDatabaseError(error);
  if (!data) throw new ClaimError("RATE_LIMITED");
}
export async function createBatch(db: Db, key: string, input: z.infer<typeof createBatchSchema>) {
  const { data, error } = await db.rpc("create_batch", { p_claim_ids: input.claim_ids, p_processor_id: null, p_idempotency_key: key });
  if (error) throwDatabaseError(error);
  const receipt = unwrapClaimRpc(data, commandReceipt);
  // A unified PARTNER organization is also the processor (ADR-035): dispatch
  // immediately so the batch lands in Pengolahan & Recovery without a manual
  // "kirim ke mitra" step. The dispatch command keeps its own idempotency key.
  if (receipt.status === "OPEN") return dispatchBatch(db, receipt.batch_id, `${key}d`);
  return receipt;
}
export async function dispatchBatch(db: Db, id: string, key: string) {
  const { data, error } = await db.rpc("dispatch_batch", { p_batch_id: id, p_idempotency_key: key });
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, commandReceipt);
}
export async function receiveBatch(db: Db, id: string, key: string, input: z.infer<typeof receiveBatchSchema>) {
  const { data, error } = await db.rpc("receive_batch", { p_batch_id: id, p_idempotency_key: key, p_received_weight_g: input.received_weight_g, p_evidence_id: input.evidence_id, p_reason: input.reason ?? null });
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, commandReceipt);
}
export async function recordOutcome(db: Db, id: string, key: string, input: z.infer<typeof outcomeSchema>) {
  const { data, error } = await db.rpc("record_outcome", { p_batch_id: id, p_idempotency_key: key, p_recovered_weight_g: input.recovered_weight_g,
    p_residual_weight_g: input.residual_weight_g, p_evidence_id: input.evidence_id, p_reason: input.reason ?? null });
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, commandReceipt);
}
export type BatchScope = "collection" | "processing";
export async function listBatches(db: Db, scope: BatchScope, filters: z.infer<typeof batchListSchema>) {
  const { data, error } = await db.rpc("list_batches", { p_scope: scope === "collection" ? "COLLECTION" : "PROCESSING", p_limit: filters.limit, p_before_created_at: filters.cursor?.created_at ?? null, p_before_id: filters.cursor?.id ?? null });
  if (error) throwDatabaseError(error);
  const rows = unwrapClaimRpc(data, z.array(summary));
  const items = rows.slice(0, filters.limit), last = items.at(-1);
  return { items, next_cursor: rows.length > filters.limit && last ? encodeClaimCursor({ id: last.batch_id, created_at: last.created_at }) : null };
}
export async function getBatch(db: Db, id: string) {
  const { data, error } = await db.rpc("get_batch", { p_batch_id: id });
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, detail);
}
export async function getBatchWithEvidence(db: Db, id: string) {
  const batch = await getBatch(db, id);
  const { data: images, error } = await db.from("recovery_evidence").select("id,private_path").eq("batch_id", id);
  if (error) throwDatabaseError(error);
  if (!images?.length) return { ...batch, evidence: [] };
  const signed = await db.storage.from("recovery-evidence").createSignedUrls(images.map((image) => image.private_path), 600);
  if (signed.error || !signed.data) throw new ClaimError("SERVICE_UNAVAILABLE");
  return { ...batch, evidence: images.map((image) => {
    const entry = signed.data.find((item) => item.path === image.private_path);
    if (!entry || entry.error || !entry.signedUrl) throw new ClaimError("SERVICE_UNAVAILABLE");
    return { id: image.id, url: entry.signedUrl, expires_in: 600 };
  }) };
}
export async function uploadRecoveryEvidence(db: Db, storage: EvidenceStorage, id: string, form: FormData) {
  const batch = await getBatch(db, id); // Reauthorize before privileged upload.
  if (!["IN_TRANSIT", "RECEIVED"].includes(batch.status)) throw new ClaimError("INVALID_STATE");
  const keys = [...form.keys()], file = form.get("image");
  if (keys.length !== 1 || keys[0] !== "image" || !(file instanceof File)) throw new ClaimError("VALIDATION_ERROR");
  if (file.size > MAX_IMAGE_BYTES) throw new ClaimError("PAYLOAD_TOO_LARGE");
  const normalized = await normalizeClaimImage(new Uint8Array(await file.arrayBuffer()), file.type);
  const path = `${id}/${randomUUID()}/${normalized.sha256}.webp`;
  const uploaded = await storage.upload(path, normalized.bytes, { contentType: "image/webp", cacheControl: "0", upsert: false });
  if (uploaded.error) throw new ClaimError("SERVICE_UNAVAILABLE");
  const registered = await db.rpc("register_recovery_evidence", { p_batch_id: id, p_private_path: path });
  try {
    if (registered.error) throwDatabaseError(registered.error);
    return unwrapClaimRpc(registered.data, z.object({ id: z.uuid(), batch_id: z.uuid(), is_demo: z.literal(true) }).strict());
  } catch (error) {
    // Retain uncertain commits; only compensate a definite business rejection.
    if (error instanceof ClaimError && ["NOT_FOUND", "INVALID_STATE", "INVALID_IMAGE", "RATE_LIMITED", "FORBIDDEN"].includes(error.code)) {
      try { await storage.remove([path]); } catch { /* Private orphan; protected reconciliation only. */ }
    }
    throw error;
  }
}
