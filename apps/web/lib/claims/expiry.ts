import type { Database } from "../db/types.ts";

/** Display-only derivation; every token RPC independently checks the DB clock. */
export function withClaimExpiry<T extends { status: Database["public"]["Enums"]["claim_status"]; expires_at: string | null }>(claim: T, now = Date.now()) {
  return { ...claim, status: claim.status === "READY_FOR_DROPOFF" && claim.expires_at && Date.parse(claim.expires_at) <= now
    ? "EXPIRED" as const : claim.status };
}
