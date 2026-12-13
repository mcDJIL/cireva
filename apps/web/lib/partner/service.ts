import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../db/types.ts";
import { throwDatabaseError } from "../claims/errors.ts";
import { unwrapClaimRpc } from "../claims/qr.ts";
import { claimListSchema, encodeClaimCursor, CLAIM_STATUSES } from "../claims/validation.ts";

const count = z.number().int().nonnegative().safe();
const timestamp = z.iso.datetime({ offset: true });
const material = z.enum(["GLASS", "PET", "HDPE", "PP", "PMMA", "ALUMINIUM", "MIXED", "UNKNOWN"]);
const batchStatus = z.enum(["OPEN", "IN_TRANSIT", "RECEIVED", "RECOVERED", "PARTIALLY_RECOVERED", "NOT_RECOVERED"]);

const cursorSchema = claimListSchema.shape.cursor;
const pageBase = z.object({ limit: claimListSchema.shape.limit, cursor: cursorSchema });
const wibDate = z.iso.date().transform((value) => `${value}T00:00:00+07:00`);

export const partnerReceiptQuery = pageBase.extend({
  result: z.enum(["ACCEPTED", "REJECTED"]).optional(),
  unbatched: z.literal("1").optional(),
  from: wibDate.optional(),
  to: wibDate.optional(),
}).strict().refine((value) => !value.from || !value.to || Date.parse(value.from) < Date.parse(value.to));

const receipt = z.object({
  claim_id: z.uuid(), result: z.enum(["ACCEPTED", "REJECTED"]), verified_at: timestamp,
  measured_weight_g: count.nullable(), material_category: material.nullable(),
  sku: z.string(), product_name: z.string(), brand_id: z.uuid(), brand_name: z.string(),
  point_id: z.uuid(), point_name: z.string(),
  batch_id: z.uuid().nullable(), batch_status: batchStatus.nullable(),
  has_reason: z.boolean(), available_for_batch: z.boolean(),
}).strict();
export type PartnerReceipt = z.infer<typeof receipt>;

const processor = z.object({ id: z.uuid(), name: z.string() }).strict();
export type ProcessorOption = z.infer<typeof processor>;

const batchDetail = z.object({
  batch_id: z.uuid(), status: batchStatus, brand_id: z.uuid(), partner_id: z.uuid(), processor_id: z.uuid(),
  material_category: material, created_at: timestamp, is_demo: z.literal(true),
  collected_weight_g: count, received_weight_g: count.nullable(), recovered_weight_g: count.nullable(), residual_weight_g: count.nullable(),
  items: z.array(z.object({ claim_id: z.uuid(), sku: z.string(), status: z.enum(CLAIM_STATUSES), measured_weight_g: count }).strict()).max(100),
  events: z.array(z.object({ id: z.uuid(), event_type: z.enum(["RECEIPT", "OUTCOME"]), received_weight_g: count.nullable(),
    recovered_weight_g: count.nullable(), residual_weight_g: count.nullable(), evidence_id: z.uuid(), recorded_at: timestamp,
    has_reason: z.boolean() }).strict()).max(2),
}).strict();
export type PartnerBatchDetail = z.infer<typeof batchDetail>;

const batchSummary = z.object({
  batch_id: z.uuid(), status: batchStatus, brand_id: z.uuid(), partner_id: z.uuid(), processor_id: z.uuid(),
  material_category: material, created_at: timestamp, is_demo: z.literal(true),
  collected_weight_g: count, item_count: count,
}).strict();
export type PartnerBatchSummary = z.infer<typeof batchSummary>;

export const partnerBatchQuery = pageBase.strict();
export const partnerLedgerQuery = pageBase.extend({ event_type: z.enum(["PARTNER_FEE_EARNED", "PROCESSOR_FEE_EARNED"]).optional() }).strict();

export type PartnerLedgerEntry = {
  id: string; claim_id: string | null; campaign_id: string | null;
  event_type: "PARTNER_FEE_EARNED" | "PROCESSOR_FEE_EARNED";
  amount_rp: number; direction: "CREDIT" | "DEBIT"; beneficiary_org_id: string | null; created_at: string;
};

type Db = SupabaseClient<Database>;

export async function listPartnerReceipts(db: Db, filters: z.infer<typeof partnerReceiptQuery>) {
  const { data, error } = await db.rpc("list_partner_receipts", {
    p_result: filters.result ?? null,
    p_unbatched: filters.unbatched ? true : null,
    p_from: filters.from ?? null,
    p_to: filters.to ?? null,
    p_limit: filters.limit,
    p_before_verified_at: filters.cursor?.created_at ?? null,
    p_before_id: filters.cursor?.id ?? null,
  });
  if (error) throwDatabaseError(error);
  const rows = unwrapClaimRpc(data, z.array(receipt).max(101));
  const items = rows.slice(0, filters.limit), last = items.at(-1);
  return { items, next_cursor: rows.length > filters.limit && last ? encodeClaimCursor({ id: last.claim_id, created_at: last.verified_at }) : null };
}

export async function listProcessorOptions(db: Db) {
  const { data, error } = await db.rpc("partner_processor_options");
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, z.array(processor).max(50));
}

export async function getPartnerBatch(db: Db, id: string) {
  const { data, error } = await db.rpc("get_partner_batch", { p_batch_id: id });
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, batchDetail);
}

export async function listPartnerBatches(db: Db, scope: "collection" | "processing", filters: z.infer<typeof partnerBatchQuery>) {
  const { data, error } = await db.rpc("list_batches", {
    p_scope: scope === "collection" ? "COLLECTION" : "PROCESSING",
    p_limit: filters.limit,
    p_before_created_at: filters.cursor?.created_at ?? null,
    p_before_id: filters.cursor?.id ?? null,
  });
  if (error) throwDatabaseError(error);
  const rows = unwrapClaimRpc(data, z.array(batchSummary).max(101));
  const items = rows.slice(0, filters.limit), last = items.at(-1);
  return { items, next_cursor: rows.length > filters.limit && last ? encodeClaimCursor({ id: last.batch_id, created_at: last.created_at }) : null };
}

/** RLS restricts rows to the partner's own organizations; the org filter is defense in depth. */
export async function listPartnerLedger(db: Db, orgIds: string[], filters: z.infer<typeof partnerLedgerQuery>) {
  if (orgIds.length === 0) return { items: [] as PartnerLedgerEntry[], next_cursor: null as string | null };
  let query = db.from("ledger_entries")
    .select("id,claim_id,campaign_id,event_type,amount_rp,direction,beneficiary_org_id,created_at")
    .in("beneficiary_org_id", orgIds)
    .in("event_type", ["PARTNER_FEE_EARNED", "PROCESSOR_FEE_EARNED"])
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(filters.limit + 1);
  if (filters.event_type) query = query.eq("event_type", filters.event_type);
  if (filters.cursor) {
    const { created_at, id } = filters.cursor;
    query = query.or(`created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id})`);
  }
  const { data, error } = await query;
  if (error) throwDatabaseError(error);
  const rows = (data ?? []).map((row) => ({ ...row, event_type: row.event_type as PartnerLedgerEntry["event_type"] }));
  const items = rows.slice(0, filters.limit) as PartnerLedgerEntry[];
  const last = items.at(-1);
  return { items, next_cursor: rows.length > filters.limit && last ? encodeClaimCursor({ id: last.id, created_at: last.created_at }) : null };
}

/** Sum of earned fees for the partner organizations (simulated obligations, not payouts). */
export function sumEarned(entries: PartnerLedgerEntry[], orgIds: string[]) {
  let partnerFee = 0, processorEarned = 0;
  for (const entry of entries) {
    if (entry.event_type === "PARTNER_FEE_EARNED") partnerFee += entry.amount_rp;
    if (entry.event_type === "PROCESSOR_FEE_EARNED") processorEarned += entry.amount_rp;
  }
  return { partnerFee, processorEarned, total: partnerFee + processorEarned, orgCount: orgIds.length };
}
