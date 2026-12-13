import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "../db/types.ts";
import { encodeClaimCursor } from "../claims/validation.ts";
import { withClaimExpiry } from "../claims/expiry.ts";
import type { ClaimStatus } from "../ui/status.ts";

type Db = SupabaseClient<Database>;

export type WalletSummary = {
  final_points: number;
  pending_points: number;
  program_cost_rp: number;
  is_demo: true;
};

export const COLLECTED_STATUSES = ["COLLECTED", "IN_TRANSIT", "RECEIVED_BY_PROCESSOR", "PROCESSING_COMPLETED", "RECOVERED", "NOT_RECOVERED"] as const;
export const RUNNING_STATUSES = ["SCANNED", "AWAITING_CONFIRMATION", "REVIEW_REQUIRED", "READY_FOR_DROPOFF"] as const;

/** Wallet derives from the append-only consumer ledger; no balance column exists. */
export async function getWalletSummary(db: Db, userId: string): Promise<WalletSummary> {
  const [ledger, pending] = await Promise.all([
    db.from("ledger_entries")
      .select("event_type,direction,amount_points,amount_rp")
      .eq("beneficiary_user_id", userId),
    db.from("claims")
      .select("rate_snapshot,expires_at")
      .eq("consumer_id", userId)
      .eq("status", "READY_FOR_DROPOFF"),
  ]);
  if (ledger.error || pending.error) throw new Error("WALLET_UNAVAILABLE");

  let finalPoints = 0;
  let programCostRp = 0;
  for (const row of ledger.data ?? []) {
    if (row.event_type === "CONSUMER_POINTS_CREDIT") finalPoints += row.amount_points ?? 0;
    else if (row.event_type === "REWARD_POINTS_DEBIT") finalPoints -= row.amount_points ?? 0;
    else if (row.event_type === "CONSUMER_COST_EARNED" && row.direction === "CREDIT") programCostRp += row.amount_rp ?? 0;
  }

  const now = Date.now();
  let pendingPoints = 0;
  for (const claim of pending.data ?? []) {
    if (!claim.expires_at || Date.parse(claim.expires_at) <= now) continue;
    const points = readSnapshotPoints(claim.rate_snapshot);
    if (points !== null) pendingPoints += points;
  }

  return { final_points: finalPoints, pending_points: pendingPoints, program_cost_rp: programCostRp, is_demo: true };
}

function readSnapshotPoints(snapshot: Json | null): number | null {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return null;
  const value = (snapshot as Record<string, Json>).points_award;
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export async function countConsumerClaims(db: Db, userId: string, statuses?: readonly ClaimStatus[]) {
  let query = db.from("claims").select("id", { count: "exact", head: true }).eq("consumer_id", userId);
  if (statuses) query = query.in("status", [...statuses]);
  const { count, error } = await query;
  if (error) throw new Error("WALLET_UNAVAILABLE");
  return count ?? 0;
}

const HISTORY_FIELDS = "id,status,created_at,updated_at,expires_at,products(sku,name,material_category),collection_points(name)" as const;

export type HistoryClaim = {
  id: string;
  status: ClaimStatus;
  created_at: string;
  updated_at: string;
  expires_at: string | null;
  product: { sku: string; name: string; material_category: Database["public"]["Enums"]["material_category"] } | null;
  point_name: string | null;
};

export async function listHistoryClaims(db: Db, userId: string, options: { limit: number; status?: ClaimStatus; cursor?: { created_at: string; id: string } }) {
  let query = db.from("claims").select(HISTORY_FIELDS).eq("consumer_id", userId)
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(options.limit + 1);
  const now = new Date().toISOString();
  if (options.status === "EXPIRED") query = query.in("status", ["EXPIRED", "READY_FOR_DROPOFF"]).lte("expires_at", now);
  else if (options.status === "READY_FOR_DROPOFF") query = query.eq("status", options.status).gt("expires_at", now);
  else if (options.status) query = query.eq("status", options.status);
  if (options.cursor) {
    const { created_at, id } = options.cursor;
    query = query.or(`created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id})`);
  }
  const { data, error } = await query;
  if (error) throw new Error("WALLET_UNAVAILABLE");

  const rows = (data ?? []).slice(0, options.limit).map((row) => {
    const claim = withClaimExpiry({ ...row, product: null, point_name: null });
    const product = Array.isArray(row.products) ? row.products[0] : row.products;
    const point = Array.isArray(row.collection_points) ? row.collection_points[0] : row.collection_points;
    return {
      id: claim.id,
      status: claim.status,
      created_at: claim.created_at,
      updated_at: claim.updated_at,
      expires_at: claim.expires_at,
      product: product && typeof product === "object" && "sku" in product
        ? { sku: product.sku, name: product.name, material_category: product.material_category }
        : null,
      point_name: point && typeof point === "object" && "name" in point ? point.name : null,
    } satisfies HistoryClaim;
  });
  const last = rows.at(-1);
  return {
    items: rows,
    next_cursor: (data?.length ?? 0) > options.limit && last ? encodeClaimCursor(last) : null,
  };
}

export const MATERIAL_LABELS: Record<Database["public"]["Enums"]["material_category"], string> = {
  GLASS: "Kaca",
  PET: "PET",
  HDPE: "HDPE",
  PP: "PP",
  PMMA: "Akrilik (PMMA)",
  ALUMINIUM: "Aluminium",
  MIXED: "Campuran",
  UNKNOWN: "Belum teridentifikasi",
};
