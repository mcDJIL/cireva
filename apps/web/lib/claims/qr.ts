import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "../db/types.ts";
import { ClaimError, throwDatabaseError } from "./errors.ts";

export const confirmClaimSchema = z.object({ candidate_id: z.uuid() }).strict();
export const emptyReissueSchema = z.object({}).strict();
export const dropoffTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/).refine((token) => {
  const bytes = Buffer.from(token, "base64url");
  return bytes.length === 32 && bytes.toString("base64url") === token;
});
export const lookupDropoffSchema = z.object({ token: dropoffTokenSchema }).strict();

export function hashDropoffToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function generateDropoffToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashDropoffToken(token) };
}

const utcTimestamp = z.iso.datetime({ offset: true }).transform((value) => new Date(value).toISOString());
const issueReceiptSchema = z.object({
  claim_id: z.uuid(), status: z.literal("READY_FOR_DROPOFF"),
  token_expires_at: utcTimestamp, claim_expires_at: utcTimestamp,
  pending_points: z.number().int().nonnegative(), is_demo: z.literal(true),
}).strict();
const lookupReceiptSchema = z.object({
  claim_id: z.uuid(), status: z.literal("READY_FOR_DROPOFF"), point_id: z.uuid(), collection_point: z.string(),
  pending_points: z.number().int().nonnegative(), is_demo: z.literal(true),
  token_expires_at: utcTimestamp, claim_expires_at: utcTimestamp,
  product: z.object({ id: z.uuid(), sku: z.string(), name: z.string(), material_category: z.enum(["GLASS", "PET", "HDPE", "PP", "PMMA", "ALUMINIUM", "MIXED", "UNKNOWN"]) }).strict(),
}).strict();

export function unwrapClaimRpc<T>(value: Json | null, schema: z.ZodType<T>): T {
  const denied = z.object({ error: z.string() }).strict().safeParse(value);
  if (denied.success) throwDatabaseError({ message: denied.data.error });
  const parsed = z.object({ data: schema }).strict().safeParse(value);
  if (!parsed.success) throw new ClaimError("SERVICE_UNAVAILABLE");
  return parsed.data.data;
}

type Db = Pick<SupabaseClient<Database>, "rpc">;

/** Secret remains request-local. SQL receives only its SHA-256; no response cache/replay. */
export async function confirmClaim(db: Db, claimId: string, candidateId: string) {
  const secret = generateDropoffToken();
  const { data, error } = await db.rpc("confirm_claim", { p_claim_id: claimId, p_candidate_id: candidateId, p_token_hash: secret.hash });
  if (error) throwDatabaseError(error);
  return { ...unwrapClaimRpc(data, issueReceiptSchema), token: secret.token, qr_payload: secret.token };
}

export async function reissueDropoffToken(db: Db, claimId: string) {
  const secret = generateDropoffToken();
  const { data, error } = await db.rpc("reissue_dropoff_token", { p_claim_id: claimId, p_token_hash: secret.hash });
  if (error) throwDatabaseError(error);
  return { ...unwrapClaimRpc(data, issueReceiptSchema), token: secret.token, qr_payload: secret.token };
}

export async function lookupDropoff(db: Db, token: string) {
  if (!dropoffTokenSchema.safeParse(token).success) throw new ClaimError("VALIDATION_ERROR");
  const { data, error } = await db.rpc("lookup_dropoff", { p_token_hash: hashDropoffToken(token) });
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, lookupReceiptSchema);
}
