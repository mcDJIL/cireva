import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../db/types.ts";
import { throwDatabaseError } from "../claims/errors.ts";
import { unwrapClaimRpc } from "../claims/qr.ts";
import { claimListSchema, encodeClaimCursor, CLAIM_STATUSES } from "../claims/validation.ts";
import { brandMetricsQuery, periodArgs, validPeriod } from "./service.ts";

const count = z.number().int().nonnegative().safe();
const amount = z.number().int().min(0).max(2_147_483_647);
const timestamp = z.iso.datetime({ offset: true });
const event = z.enum(["CONSUMER_POINTS_CREDIT","CONSUMER_COST_EARNED","PARTNER_FEE_EARNED","PROCESSOR_FEE_RESERVED","PLATFORM_FEE_EARNED","PROCESSOR_RESERVE_RELEASE","PROCESSOR_FEE_EARNED","DEMO_FUNDING","REWARD_POINTS_DEBIT","CORRECTION"]);
const pagination = z.object({ limit: claimListSchema.shape.limit, cursor: claimListSchema.shape.cursor });
export const campaignListQuery = pagination.strict();
export const ledgerQuery = pagination.extend({ from: brandMetricsQuery.shape.from, to: brandMetricsQuery.shape.to, campaign_id: z.uuid().optional(), event_type: event.optional() }).strict().refine(validPeriod);
export const auditQuery = pagination.extend({ from: brandMetricsQuery.shape.from, to: brandMetricsQuery.shape.to, campaign_id: z.uuid().optional(), entity_type: z.enum(["claim","batch","campaign"]).optional() }).strict().refine(validPeriod);
export const rateInput = z.object({ product_id: z.uuid(), expected_version: amount, points_award: amount, consumer_cost_rp: amount, partner_fee_rp: amount,
  processor_fee_rp: amount, platform_fee_rp: amount, effective_at: timestamp }).strict();
export const fundingInput = z.object({ amount_rp: amount.positive() }).strict();
const demo = { is_demo: z.literal(true) };
const campaign = z.object({ campaign_id: z.uuid(), brand_id: z.uuid(), name: z.string(), status: z.enum(["DRAFT","ACTIVE","PAUSED","CLOSED"]), version: count,
  created_at: timestamp, funded_rp: count, committed_rp: count, available_rp: count, ledger_funding_rp: count, ...demo }).strict();
const rate = z.object({ id: z.uuid(), campaign_id: z.uuid(), product_id: z.uuid(), version: count, points_award: amount, consumer_cost_rp: amount,
  partner_fee_rp: amount, processor_fee_rp: amount, platform_fee_rp: amount, effective_at: timestamp, ends_at: timestamp.nullable(), created_at: timestamp, ...demo }).strict();
const ledger = z.object({ id: z.uuid(), campaign_id: z.uuid(), claim_id: z.uuid().nullable(), event_type: event, amount_points: count, amount_rp: count,
  direction: z.enum(["CREDIT","DEBIT"]), reversal_of: z.uuid().nullable(), beneficiary_org_id: z.uuid().nullable(), created_at: timestamp, ...demo }).strict();
const audit = z.object({ id: z.uuid(), entity_type: z.enum(["claim","batch","campaign"]), entity_id: z.uuid(), action: z.string().max(64), old_status: z.string().nullable(),
  new_status: z.string().nullable(), created_at: timestamp, metadata: z.object({ rate_id: z.uuid().optional(), product_id: z.uuid().optional(), version: count.optional(), amount_rp: count.optional() }).strict(), ...demo }).strict();
const rateReceipt = z.object({ campaign_id: z.uuid(), rate_id: z.uuid(), product_id: z.uuid(), version: count, effective_at: timestamp, ...demo }).strict();
const fundingReceipt = z.object({ campaign_id: z.uuid(), funded_rp: count, committed_rp: count, available_rp: count, version: count, ...demo }).strict();
export const reportClaim = z.object({ claim_id: z.uuid(), sku: z.string(), collection_point: z.string(), accepted_at: timestamp, material_category: z.string(), measured_weight_g: count,
  claim_status: z.enum(CLAIM_STATUSES), points_award: count, consumer_cost_rp: count, partner_fee_rp: count, processor_reserved_rp: count, processor_earned_rp: count, platform_fee_rp: count, ...demo }).strict();
export const reportBatch = z.object({ batch_id: z.uuid(), cohort_complete: z.boolean(), matching_cohort_units: count, received_weight_g: count.nullable(), recovered_weight_g: count.nullable(), residual_weight_g: count.nullable(), ...demo }).strict();
const report = z.object({ claims: z.array(reportClaim).max(10000), batches: z.array(reportBatch).max(10000), from: timestamp, to: timestamp, as_of: timestamp, ...demo }).strict()
  .refine((value) => value.claims.length + value.batches.length <= 10000);
export type BrandReport = z.infer<typeof report>;
type Db = SupabaseClient<Database>;
type Page = z.infer<typeof campaignListQuery>;
function pageArgs(input: Page) { return { p_limit: input.limit, p_before: input.cursor?.created_at ?? null, p_before_id: input.cursor?.id ?? null }; }
function pageResult<T extends { created_at: string }>(rows: T[], limit: number, getId: (item: T) => string) {
  const items = rows.slice(0, limit), last = items.at(-1);
  return { items, next_cursor: rows.length > limit && last ? encodeClaimCursor({ id: getId(last), created_at: last.created_at }) : null };
}
export async function listCampaigns(db: Db, input: Page) {
  const { data, error } = await db.rpc("list_brand_finance", { p_kind: "campaigns", ...pageArgs(input) });
  if (error) throwDatabaseError(error);
  return pageResult(unwrapClaimRpc(data, z.array(campaign).max(101)), input.limit, (row) => row.campaign_id);
}
export async function listRates(db: Db, id: string, input: Page) {
  const { data, error } = await db.rpc("list_brand_finance", { p_kind: "rates", p_campaign: id, ...pageArgs(input) });
  if (error) throwDatabaseError(error);
  return pageResult(unwrapClaimRpc(data, z.array(rate).max(101)), input.limit, (row) => row.id);
}
export async function listLedger(db: Db, input: z.infer<typeof ledgerQuery>) {
  const { data, error } = await db.rpc("list_brand_finance", { p_kind: "ledger", p_from: input.from, p_to: input.to, p_campaign: input.campaign_id ?? null, p_event: input.event_type ?? null, ...pageArgs(input) });
  if (error) throwDatabaseError(error);
  return pageResult(unwrapClaimRpc(data, z.array(ledger).max(101)), input.limit, (row) => row.id);
}
export async function listAudit(db: Db, input: z.infer<typeof auditQuery>) {
  const { data, error } = await db.rpc("list_brand_finance", { p_kind: "audit", p_from: input.from, p_to: input.to, p_campaign: input.campaign_id ?? null, p_entity: input.entity_type ?? null, ...pageArgs(input) });
  if (error) throwDatabaseError(error);
  return pageResult(unwrapClaimRpc(data, z.array(audit).max(101)), input.limit, (row) => row.id);
}
export async function appendRate(db: Db, id: string, key: string, input: z.infer<typeof rateInput>) {
  const { data, error } = await db.rpc("append_campaign_rate", { p_campaign_id: id, p_product_id: input.product_id, p_expected_version: input.expected_version, p_points_award: input.points_award,
    p_consumer_cost_rp: input.consumer_cost_rp, p_partner_fee_rp: input.partner_fee_rp, p_processor_fee_rp: input.processor_fee_rp, p_platform_fee_rp: input.platform_fee_rp,
    p_effective_at: input.effective_at, p_idempotency_key: key });
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, rateReceipt);
}
export async function fundCampaign(db: Db, id: string, key: string, input: z.infer<typeof fundingInput>) {
  const { data, error } = await db.rpc("fund_demo_campaign", { p_campaign_id: id, p_amount_rp: input.amount_rp, p_idempotency_key: key });
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, fundingReceipt);
}
export async function getReport(db: Db, input: z.infer<typeof brandMetricsQuery>) {
  const { data, error } = await db.rpc("get_brand_report", periodArgs(input));
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, report);
}
