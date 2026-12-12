import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import type { Database, Json } from "../db/types.ts";
import { getVisionProvider } from "../vision/index.ts";
import { createManualVisionProvider } from "../vision/manual-provider.ts";
import type { VisionProvider, VisionResult, VisionCatalogEntry } from "../vision/types.ts";
import { ClaimError, throwDatabaseError } from "./errors.ts";
import { MAX_IMAGE_BYTES, normalizeClaimImage } from "./image.ts";
import { identificationStartSchema, recognitionReceiptSchema, SAFE_VISION_REASONS, type reviewDecisionSchema, type reviewListSchema } from "./recognition-validation.ts";
import { encodeClaimCursor } from "./validation.ts";
import { getClaimEvidence } from "./service.ts";

type Db = SupabaseClient<Database>;
type Recorder = Pick<Db, "rpc">;
const fallback = (reason: string) => createManualVisionProvider(reason).identify({ image: new Uint8Array(), catalog: [] });

async function recognizeStoredImage(db: Db, claimId: string, provider: VisionProvider): Promise<VisionResult> {
  const { data: image, error } = await db.from("claim_images").select("private_path,sha256,capture_source").eq("claim_id", claimId).maybeSingle();
  if (error || !image) return fallback("vision_evidence_unavailable");
  if (image.capture_source === "MANUAL_REVIEW") return fallback("manual_capture_requires_review");

  const { data: rows, error: catalogError } = await db.from("catalog_products").select("id,sku,name,form,material_category").limit(101);
  if (catalogError) return fallback("vision_catalog_unavailable");
  // P0 catalog is small; do not silently omit products from a truncated catalog.
  if (!rows?.length || rows.length > 100) return fallback("vision_catalog_empty");
  const catalog: VisionCatalogEntry[] = rows.flatMap((row) => row.id && row.sku && row.name && row.form && row.material_category ? [{
    id: row.id, sku: row.sku, name: row.name, form: row.form, materialCategory: row.material_category,
  }] : []);

  const downloaded = await db.storage.from("claim-evidence").download(image.private_path);
  if (downloaded.error || !downloaded.data) return fallback("vision_evidence_unavailable");
  const blob = downloaded.data;
  if (!blob.size || blob.size > MAX_IMAGE_BYTES || blob.type !== "image/webp") return fallback("vision_invalid_evidence");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== image.sha256) return fallback("vision_invalid_evidence");
  try {
    // Decode again at the outbound boundary; no URL, original metadata or user identity goes to AI.
    const normalized = await normalizeClaimImage(bytes, "image/webp");
    const result = await provider.identify({ image: normalized.bytes, catalog, timeoutMs: 20_000 });
    const ids = new Set(catalog.map((entry) => entry.id));
    if (result.candidates.some((candidate) => !ids.has(candidate.productId))) return fallback("vision_candidate_ineligible");
    return result;
  } catch { return fallback("vision_unavailable"); }
}

export async function identifyClaim(db: Db, recorder: Recorder, userId: string, claimId: string, provider = getVisionProvider()) {
  const started = await db.rpc("begin_claim_identification", { p_claim_id: claimId });
  if (started.error) throwDatabaseError(started.error);
  const parsed = identificationStartSchema.safeParse(started.data);
  if (!parsed.success) throw new ClaimError("SERVICE_UNAVAILABLE");
  if ("result" in parsed.data) return parsed.data.result;

  let result: VisionResult;
  try { result = await recognizeStoredImage(db, claimId, provider); }
  catch { result = await fallback("vision_unavailable"); }
  const payload: Json = {
    source: result.source, decision: result.decision, model_version: result.modelVersion?.slice(0, 200) ?? null,
    candidates: result.candidates.slice(0, 3).map((candidate) => ({ product_id: candidate.productId })),
    reasons: result.reasons.slice(0, 10).map((reason) => SAFE_VISION_REASONS.has(reason) ? reason : "vision_unavailable"),
  };
  const saved = await recorder.rpc("record_vision_result", {
    p_claim_id: claimId, p_consumer_id: userId, p_lease_id: parsed.data.lease_id, p_expected_version: parsed.data.version, p_result: payload,
  });
  if (saved.error) throwDatabaseError(saved.error);
  const receipt = recognitionReceiptSchema.safeParse(saved.data);
  if (!receipt.success) throw new ClaimError("SERVICE_UNAVAILABLE");
  return receipt.data;
}

export async function reviewClaim(db: Db, claimId: string, input: z.infer<typeof reviewDecisionSchema>) {
  const { data, error } = await db.rpc("review_claim", {
    p_claim_id: claimId, p_decision: input.decision, p_product_id: input.decision === "APPROVE" ? input.product_id : null, p_reason: input.reason,
  });
  if (error) throwDatabaseError(error);
  const receipt = recognitionReceiptSchema.safeParse(data);
  if (!receipt.success) throw new ClaimError("SERVICE_UNAVAILABLE");
  return receipt.data;
}

export async function listReviews(db: Db, filters: z.infer<typeof reviewListSchema>) {
  let query = db.from("claims").select("id,point_id,version,created_at")
    .eq("status", "REVIEW_REQUIRED").order("created_at", { ascending: false }).order("id", { ascending: false }).limit(filters.limit + 1);
  if (filters.cursor) {
    const { created_at, id } = filters.cursor;
    query = query.or(`created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id})`);
  }
  const { data, error } = await query;
  if (error) throwDatabaseError(error);
  const rows = (data ?? []).slice(0, filters.limit);
  const items = [];
  for (const row of rows) {
    // RLS is rechecked on each signing request; a concurrently resolved item may disappear.
    try { items.push({ ...row, evidence: await getClaimEvidence(db, row.id) }); }
    catch (error) {
      if (error instanceof ClaimError && error.code === "NOT_FOUND") continue;
      throw error;
    }
  }
  const last = rows.at(-1);
  return { items, next_cursor: (data?.length ?? 0) > filters.limit && last ? encodeClaimCursor(last) : null };
}
