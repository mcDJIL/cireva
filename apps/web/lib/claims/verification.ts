import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../db/types.ts";
import { throwDatabaseError } from "./errors.ts";
import { dropoffTokenSchema, hashDropoffToken, unwrapClaimRpc } from "./qr.ts";

export const idempotencyKeySchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$/);
export const acceptClaimSchema = z.object({
  token: dropoffTokenSchema,
  measured_weight_g: z.number().int().min(1).max(2_147_483_647),
  material_confirmed: z.enum(["GLASS", "PET", "HDPE", "PP", "PMMA", "ALUMINIUM", "MIXED", "UNKNOWN"]),
  physical_checked: z.literal(true),
}).strict();
export const rejectClaimSchema = z.object({ token: dropoffTokenSchema, reason: z.string().trim().min(1).max(240) }).strict();

const nonNegativeInteger = z.number().int().nonnegative();
const acceptedReceipt = z.object({
  claim_id: z.uuid(), status: z.literal("COLLECTED"), verification_id: z.uuid(), measured_weight_g: z.number().int().positive(),
  points_awarded: nonNegativeInteger, consumer_cost_rp: nonNegativeInteger, partner_fee_rp: nonNegativeInteger,
  processor_reserved_rp: nonNegativeInteger, platform_fee_rp: nonNegativeInteger, program_commitment_rp: nonNegativeInteger,
  is_demo: z.literal(true),
}).strict();
const rejectedReceipt = z.object({ claim_id: z.uuid(), status: z.literal("REJECTED"), verification_id: z.uuid(), is_demo: z.literal(true) }).strict();
type Db = Pick<SupabaseClient<Database>, "rpc">;

/** One session-bound RPC owns the entire transaction. Never calculate awards client-side. */
export async function acceptClaim(db: Db, claimId: string, key: string, input: z.infer<typeof acceptClaimSchema>) {
  const { data, error } = await db.rpc("accept_claim", {
    p_claim_id: claimId, p_token_hash: hashDropoffToken(input.token), p_idempotency_key: key,
    p_measured_weight_g: input.measured_weight_g, p_material_confirmed: input.material_confirmed, p_physical_checked: input.physical_checked,
  });
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, acceptedReceipt);
}

export async function rejectClaim(db: Db, claimId: string, key: string, input: z.infer<typeof rejectClaimSchema>) {
  const { data, error } = await db.rpc("reject_claim", {
    p_claim_id: claimId, p_token_hash: hashDropoffToken(input.token), p_idempotency_key: key, p_reason: input.reason,
  });
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, rejectedReceipt);
}
