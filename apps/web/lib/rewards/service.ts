import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../db/types.ts";
import { ClaimError, throwDatabaseError } from "../claims/errors.ts";
import { unwrapClaimRpc } from "../claims/qr.ts";

type Db = SupabaseClient<Database>;

export const rewardIdSchema = z.uuid();
export const redemptionKeySchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$/);
const emptyRedeemSchema = z.object({}).strict();

const receiptSchema = z.object({
  redemption_id: z.uuid(),
  reward_id: z.uuid(),
  title: z.string(),
  category: z.enum(["BEAUTY_SKINCARE", "LIFESTYLE", "CASH_OUT", "GREEN_IMPACT"]),
  points_debit: z.number().int().positive(),
  remaining_points: z.number().int().nonnegative(),
  voucher_code: z.string().nullable(),
  is_demo: z.literal(true),
}).strict();

const walletSchema = z.object({
  final_points: z.number().int(),
  pending_points: z.number().int().nonnegative(),
  is_demo: z.literal(true),
}).strict();

const REWARD_FIELDS = "id,title,description,category,badge,points_cost,sort_order" as const;

export async function listRewards(db: Db) {
  const { data, error } = await db.from("rewards").select(REWARD_FIELDS).eq("active", true).order("sort_order");
  if (error) throwDatabaseError(error);
  return data ?? [];
}

export async function getWallet(db: Db) {
  const { data, error } = await db.rpc("consumer_wallet");
  if (error) throwDatabaseError(error);
  const parsed = walletSchema.safeParse(data);
  if (!parsed.success) throw new ClaimError("SERVICE_UNAVAILABLE");
  return parsed.data;
}

export async function listRedemptions(db: Db, userId: string) {
  const { data, error } = await db.from("reward_redemptions")
    .select("id,points_debit,voucher_code,status,created_at,rewards(title,category)")
    .eq("consumer_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throwDatabaseError(error);
  return (data ?? []).map((row) => ({
    id: row.id,
    points_debit: row.points_debit,
    voucher_code: row.voucher_code,
    status: row.status,
    created_at: row.created_at,
    title: Array.isArray(row.rewards) ? row.rewards[0]?.title ?? "" : row.rewards?.title ?? "",
    category: (Array.isArray(row.rewards) ? row.rewards[0]?.category : row.rewards?.category) ?? "BEAUTY_SKINCARE",
  }));
}

export async function redeemReward(db: Db, rewardId: string, key: string) {
  const { data, error } = await db.rpc("redeem_reward", { p_reward_id: rewardId, p_key: key });
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, receiptSchema);
}

export { emptyRedeemSchema };
