import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../db/types.ts";
import { throwDatabaseError } from "../claims/errors.ts";
import { unwrapClaimRpc } from "../claims/qr.ts";
import { claimListSchema, encodeClaimCursor, CLAIM_STATUSES } from "../claims/validation.ts";

const material = z.enum(["GLASS", "PET", "HDPE", "PP", "PMMA", "ALUMINIUM", "MIXED", "UNKNOWN"]);
const status = z.enum(["OPEN", "IN_TRANSIT", "RECEIVED", "RECOVERED", "PARTIALLY_RECOVERED", "NOT_RECOVERED"]);
const date = z.iso.date().transform((value) => `${value}T00:00:00+07:00`);
const filters = z.object({ from: date, to: date, product_id: z.uuid().optional(), material_category: material.optional(), point_id: z.uuid().optional() });
export const validPeriod = (value: { from: string; to: string }) => {
  const days = (Date.parse(value.to) - Date.parse(value.from)) / 86_400_000;
  return days > 0 && days <= 366;
};
export const brandMetricsQuery = filters.strict().refine(validPeriod, "Period must be 1–366 WIB days");
export const brandBatchesQuery = filters.extend({ status: status.optional(), limit: claimListSchema.shape.limit, cursor: claimListSchema.shape.cursor }).strict().refine(validPeriod);
const count = z.number().int().nonnegative().safe();
const timestamp = z.iso.datetime({ offset: true });
const collectionDay = z.object({ date: z.iso.date(), collected_units: count, collected_weight_g: count }).strict();
const outcomeMass = z.object({ batch_count: count, received_weight_g: count, recovered_weight_g: count, residual_weight_g: count });
const metrics = z.object({
  scope_brand_ids: z.array(z.uuid()).min(1), from: timestamp, to: timestamp, as_of: timestamp, is_demo: z.literal(true),
  collected_units: count, collected_weight_g: count, recovered_weight_g: count, completed_cohort_units: count,
  mixed_cohort_batches: count, receipt_discrepancy_batches: count,
  recovery_rate: z.number().min(0).max(1).nullable(),
  recovery_rate_reason: z.enum(["NO_COLLECTIONS", "COHORT_MISMATCH", "INCOMPLETE_COVERAGE", "MASS_DISCREPANCY"]).nullable(),
  return_rate: z.null(), return_rate_reason: z.literal("DISTRIBUTION_DATA_UNAVAILABLE"),
  program_cost_rp: count, partner_compensation_rp: count, processor_reserved_rp: count, processor_earned_rp: count, participating_partner_count: count,
  collection_series: z.array(collectionDay).max(366),
  outcome_period: outcomeMass.extend({ excluded_mixed_filter_batches: count, series: z.array(outcomeMass.extend({ date: z.iso.date() }).strict()).max(366) }).strict(),
}).strict();
const summary = z.object({
  batch_id: z.uuid(), brand_id: z.uuid(), partner_id: z.uuid(), processor_id: z.uuid(), material_category: material, status,
  created_at: timestamp, dispatched_at: timestamp.nullable(), received_at: timestamp.nullable(), closed_at: timestamp.nullable(),
  item_count: count, collected_weight_g: count, received_weight_g: count.nullable(), recovered_weight_g: count.nullable(), residual_weight_g: count.nullable(),
  receipt_difference_g: z.number().int().safe().nullable(), unaccounted_weight_g: count.nullable(), first_collected_at: timestamp, last_collected_at: timestamp,
  is_demo: z.literal(true),
}).strict();
const listItem = summary.extend({ matching_cohort_units: count, cohort_complete: z.boolean() }).strict();
const detail = summary.extend({
  items: z.array(z.object({ claim_id: z.uuid(), product_id: z.uuid(), sku: z.string(), point_id: z.uuid(), collection_point: z.string(), accepted_at: timestamp,
    material_category: material, measured_weight_g: count, status: z.enum(CLAIM_STATUSES) }).strict()).max(100),
  events: z.array(z.object({ event_type: z.enum(["RECEIPT", "OUTCOME"]), recorded_at: timestamp, received_weight_g: count.nullable(),
    recovered_weight_g: count.nullable(), residual_weight_g: count.nullable(), has_reason: z.boolean() }).strict()).max(2),
}).strict();
type Db = SupabaseClient<Database>;
export function periodArgs(input: z.infer<typeof brandMetricsQuery>) {
  return { p_from: input.from, p_to: input.to, p_product: input.product_id ?? null, p_material: input.material_category ?? null, p_point: input.point_id ?? null };
}
export async function getBrandMetrics(db: Db, input: z.infer<typeof brandMetricsQuery>) {
  const { data, error } = await db.rpc("get_brand_metrics", periodArgs(input));
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, metrics);
}
export async function listBrandBatches(db: Db, input: z.infer<typeof brandBatchesQuery>) {
  const { data, error } = await db.rpc("list_brand_batches", { ...periodArgs(input), p_status: input.status ?? null, p_limit: input.limit,
    p_before: input.cursor?.created_at ?? null, p_before_id: input.cursor?.id ?? null });
  if (error) throwDatabaseError(error);
  const rows = unwrapClaimRpc(data, z.array(listItem).max(101));
  const items = rows.slice(0, input.limit), last = items.at(-1);
  return { items, next_cursor: rows.length > input.limit && last ? encodeClaimCursor({ id: last.batch_id, created_at: last.created_at }) : null };
}
export async function getBrandBatch(db: Db, id: string) {
  const { data, error } = await db.rpc("get_brand_batch", { p_id: id });
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, detail);
}
