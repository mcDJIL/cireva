import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import type { Database } from "../db/types.ts";
import { ClaimError, throwDatabaseError } from "./errors.ts";
import { MAX_IMAGE_BYTES, normalizeClaimImage } from "./image.ts";
import { captureSchema, claimListSchema, createdClaimSchema, encodeClaimCursor } from "./validation.ts";
import { withClaimExpiry } from "./expiry.ts";

type Db = SupabaseClient<Database>;
export type EvidenceStorage = Pick<ReturnType<Db["storage"]["from"]>, "upload" | "remove">;

export async function consumeRequestSlot(db: Db, operation: "claim_upload" | "evidence_read" | "review_read") {
  const { data, error } = await db.rpc("consume_claim_request_slot", { p_operation: operation });
  if (error) throwDatabaseError(error);
  if (!data) throw new ClaimError("RATE_LIMITED");
}

/** Upload first, then atomically register claim + evidence through the session-bound RPC. */
export async function createClaim(db: Db, storage: EvidenceStorage, userId: string, form: FormData) {
  const keys = [...form.keys()];
  if (keys.length !== 3 || new Set(keys).size !== 3 || keys.some((key) => !["image", "point_id", "capture_source"].includes(key))) {
    throw new ClaimError("VALIDATION_ERROR");
  }
  const parsed = captureSchema.safeParse({ point_id: form.get("point_id"), capture_source: form.get("capture_source") });
  const image = form.get("image");
  if (!parsed.success || !(image instanceof File)) throw new ClaimError("VALIDATION_ERROR");
  if (image.size > MAX_IMAGE_BYTES) throw new ClaimError("PAYLOAD_TOO_LARGE");
  const normalized = await normalizeClaimImage(new Uint8Array(await image.arrayBuffer()), image.type);
  const privatePath = `${userId}/${randomUUID()}/${normalized.sha256}.webp`;
  const upload = await storage.upload(privatePath, normalized.bytes, {
    contentType: normalized.contentType, cacheControl: "0", upsert: false,
  });
  if (upload.error) throw new ClaimError("SERVICE_UNAVAILABLE");
  // On uncertain network failure the commit may have succeeded. Never delete a
  // possibly committed object: only compensate known database rejections.
  let result;
  try {
    result = await db.rpc("create_claim", {
      p_point_id: parsed.data.point_id,
      p_private_path: privatePath,
      p_capture_source: parsed.data.capture_source,
    });
  } catch { throw new ClaimError("SERVICE_UNAVAILABLE"); }
  if (result.error) {
    const knownRejection = ["NOT_FOUND", "FORBIDDEN", "AUTH_REQUIRED", "RATE_LIMITED", "VALIDATION_ERROR", "INVALID_IMAGE", "DUPLICATE_REQUEST"].includes(result.error.message);
    if (knownRejection) {
      try { await storage.remove([privatePath]); } catch { /* Private orphan; operational cleanup only. */ }
    }
    throwDatabaseError(result.error);
  }
  const created = createdClaimSchema.safeParse(result.data);
  if (!created.success) throw new ClaimError("SERVICE_UNAVAILABLE");
  return created.data;
}

const CLAIM_FIELDS = "id,point_id,product_id,status,expires_at,version,is_demo,created_at,updated_at" as const;

export async function listClaims(db: Db, userId: string, filters: z.infer<typeof claimListSchema>) {
  let query = db.from("claims").select(CLAIM_FIELDS).eq("consumer_id", userId)
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(filters.limit + 1);
  const now = new Date().toISOString();
  if (filters.status === "EXPIRED") query = query.in("status", ["EXPIRED", "READY_FOR_DROPOFF"]).lte("expires_at", now);
  else if (filters.status === "READY_FOR_DROPOFF") query = query.eq("status", filters.status).gt("expires_at", now);
  else if (filters.status) query = query.eq("status", filters.status);
  if (filters.from) query = query.gte("created_at", filters.from);
  if (filters.to) query = query.lt("created_at", filters.to);
  if (filters.cursor) {
    // Values are parsed UUID/ISO timestamps, never unvalidated PostgREST filters.
    const { created_at, id } = filters.cursor;
    query = query.or(`created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id})`);
  }
  const { data, error } = await query;
  if (error) throwDatabaseError(error);
  const items = (data ?? []).slice(0, filters.limit).map((claim) => withClaimExpiry(claim));
  const last = items.at(-1);
  return { items, next_cursor: (data?.length ?? 0) > filters.limit && last ? encodeClaimCursor(last) : null };
}

export async function getClaim(db: Db, userId: string, id: string) {
  const { data, error } = await db.from("claims").select(CLAIM_FIELDS).eq("id", id).eq("consumer_id", userId).maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new ClaimError("NOT_FOUND");
  return withClaimExpiry(data);
}

/** RLS also checks evidence access; reviewers see only the current review queue. */
export async function getClaimEvidence(db: Db, id: string) {
  const { data, error } = await db.from("claim_images").select("id,private_path,capture_source,captured_at")
    .eq("claim_id", id).maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new ClaimError("NOT_FOUND");
  const signed = await db.storage.from("claim-evidence").createSignedUrl(data.private_path, 60);
  if (signed.error || !signed.data?.signedUrl) throw new ClaimError("SERVICE_UNAVAILABLE");
  return { image_id: data.id, capture_source: data.capture_source, captured_at: data.captured_at,
    url: signed.data.signedUrl, expires_in: 60 };
}
