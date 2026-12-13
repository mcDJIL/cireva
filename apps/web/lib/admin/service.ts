import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../db/types.ts";
import { throwDatabaseError } from "../claims/errors.ts";
import { unwrapClaimRpc } from "../claims/qr.ts";
import { claimListSchema, encodeClaimCursor, CLAIM_STATUSES } from "../claims/validation.ts";

const count = z.number().int().nonnegative().safe();
const timestamp = z.iso.datetime({ offset: true });
const cursorSchema = claimListSchema.shape.cursor;
const pageBase = z.object({ limit: claimListSchema.shape.limit, cursor: cursorSchema });
const wibDate = z.iso.date().transform((value) => `${value}T00:00:00+07:00`);
const decision = z.enum(["SUGGEST", "REVIEW", "APPROVE", "REJECT"]);

export const adminClaimQuery = pageBase.extend({
  status: z.enum(CLAIM_STATUSES).optional(),
  from: wibDate.optional(),
  to: wibDate.optional(),
}).strict().refine((value) => !value.from || !value.to || Date.parse(value.from) < Date.parse(value.to));

const claimRow = z.object({
  claim_id: z.uuid(), status: z.enum(CLAIM_STATUSES), created_at: timestamp, updated_at: timestamp, expires_at: timestamp.nullable(),
  has_product: z.boolean(), sku: z.string().nullable(), product_name: z.string().nullable(), brand_name: z.string().nullable(),
  point_name: z.string().nullable(), vision_count: count, latest_decision: decision.nullable(),
  verified: z.boolean(), verification_result: z.enum(["", "ACCEPTED", "REJECTED"]), in_batch: z.boolean(),
}).strict();
export type AdminClaimRow = z.infer<typeof claimRow>;

export const adminPageQuery = pageBase.strict();

const userRow = z.object({
  user_id: z.uuid(), display_name: z.string(), city: z.string().nullable(), created_at: timestamp,
  membership_count: count, staff_count: count,
  roles: z.array(z.enum(["BRAND", "PARTNER"])), org_names: z.array(z.string()),
}).strict();
export type AdminUserRow = z.infer<typeof userRow>;

const orgRow = z.object({
  org_id: z.uuid(), type: z.enum(["BRAND", "PARTNER"]), name: z.string(), active: z.boolean(), is_demo: z.boolean(), created_at: timestamp,
  member_count: count, point_count: count, product_count: count, batch_count: count,
}).strict();
export type AdminOrgRow = z.infer<typeof orgRow>;

export const adminAuditQuery = pageBase.extend({
  from: wibDate.optional(),
  to: wibDate.optional(),
  entity: z.enum(["claim", "batch", "campaign", "organization"]).optional(),
}).strict().refine((value) => !value.from || !value.to || Date.parse(value.from) < Date.parse(value.to));

const auditRow = z.object({
  id: z.uuid(), entity_type: z.enum(["claim", "batch", "campaign", "organization"]), entity_id: z.uuid(),
  action: z.string().max(64), old_status: z.string().nullable(), new_status: z.string().nullable(), created_at: timestamp,
  metadata: z.object({ rate_id: z.uuid().optional(), product_id: z.uuid().optional(), version: count.optional(), amount_rp: count.optional(), active: z.boolean().optional() }).strict(),
}).strict();
export type AdminAuditRow = z.infer<typeof auditRow>;

export const orgStatusInput = z.object({ active: z.boolean() }).strict();
const orgStatusReceipt = z.object({ org_id: z.uuid(), active: z.boolean(), is_demo: z.literal(true) }).strict();

type Db = SupabaseClient<Database>;
type Page = z.infer<typeof pageBase>;

function pageArgs(filters: Page) {
  return { p_limit: filters.limit, p_before_created_at: filters.cursor?.created_at ?? null, p_before_id: filters.cursor?.id ?? null };
}
function pageResult<T extends { created_at: string }>(rows: T[], limit: number, getId: (item: T) => string) {
  const items = rows.slice(0, limit), last = items.at(-1);
  return { items, next_cursor: rows.length > limit && last ? encodeClaimCursor({ id: getId(last), created_at: last.created_at }) : null };
}

export async function listAdminClaims(db: Db, filters: z.infer<typeof adminClaimQuery>) {
  const { data, error } = await db.rpc("list_admin_claims", {
    p_status: filters.status ?? null, p_from: filters.from ?? null, p_to: filters.to ?? null,
    p_limit: filters.limit, p_before_created_at: filters.cursor?.created_at ?? null, p_before_id: filters.cursor?.id ?? null,
  });
  if (error) throwDatabaseError(error);
  return pageResult(unwrapClaimRpc(data, z.array(claimRow).max(101)), filters.limit, (row) => row.claim_id);
}

export async function listAdminUsers(db: Db, filters: Page) {
  const { data, error } = await db.rpc("list_admin_users", pageArgs(filters));
  if (error) throwDatabaseError(error);
  return pageResult(unwrapClaimRpc(data, z.array(userRow).max(101)), filters.limit, (row) => row.user_id);
}

export async function listAdminOrganizations(db: Db, filters: Page) {
  const { data, error } = await db.rpc("list_admin_organizations", pageArgs(filters));
  if (error) throwDatabaseError(error);
  return pageResult(unwrapClaimRpc(data, z.array(orgRow).max(101)), filters.limit, (row) => row.org_id);
}

export async function listAdminAudit(db: Db, filters: z.infer<typeof adminAuditQuery>) {
  const { data, error } = await db.rpc("list_admin_audit", {
    p_from: filters.from ?? null, p_to: filters.to ?? null, p_entity: filters.entity ?? null,
    p_limit: filters.limit, p_before_created_at: filters.cursor?.created_at ?? null, p_before_id: filters.cursor?.id ?? null,
  });
  if (error) throwDatabaseError(error);
  return pageResult(unwrapClaimRpc(data, z.array(auditRow).max(101)), filters.limit, (row) => row.id);
}

export async function setOrgActive(db: Db, orgId: string, key: string, input: z.infer<typeof orgStatusInput>) {
  const { data, error } = await db.rpc("set_org_active", { p_org_id: orgId, p_active: input.active, p_idempotency_key: key });
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, orgStatusReceipt);
}

/** Counts derived from the paged rows in the console; kept pure for tests. */
export function summarizeClaims(rows: AdminClaimRow[]) {
  return {
    total: rows.length,
    awaitingReview: rows.filter((row) => row.status === "REVIEW_REQUIRED").length,
    ready: rows.filter((row) => row.status === "READY_FOR_DROPOFF").length,
    collected: rows.filter((row) => ["COLLECTED", "IN_TRANSIT", "RECEIVED_BY_PROCESSOR", "PROCESSING_COMPLETED", "RECOVERED", "NOT_RECOVERED"].includes(row.status)).length,
  };
}