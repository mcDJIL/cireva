import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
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

export const reviewDetailSchema = z.object({
  claim_id: z.uuid(), status: z.enum(["REVIEW_REQUIRED", "AWAITING_CONFIRMATION", "REJECTED"]),
  point_id: z.uuid(), point_name: z.string().nullable(), created_at: z.iso.datetime({ offset: true }),
  latest: z.object({
    source: z.enum(["VISION_MODEL", "MANUAL_REVIEW"]), model_version: z.string().nullable(),
    decision: z.enum(["SUGGEST", "REVIEW", "APPROVE", "REJECT"]), reasons: z.array(z.string()),
    candidates: z.array(z.object({ product_id: z.uuid(), sku: z.string(), name: z.string(), material_category: z.string() })),
  }).nullable(),
  evidence: z.object({ image_id: z.uuid(), capture_source: z.enum(["CAMERA", "MANUAL_REVIEW"]), captured_at: z.iso.datetime({ offset: true }), url: z.string(), expires_in: z.number().int().positive() }),
}).strict();
export type ReviewDetail = z.infer<typeof reviewDetailSchema>;

/**
 * Full reviewer view of one current review-queue claim: latest vision result,
 * eligible candidate catalog rows and a short-lived scoped evidence URL. The
 * claim RLS policy only exposes REVIEW_REQUIRED rows to ADMIN staff.
 */
export async function getReviewDetail(db: Db, claimId: string): Promise<ReviewDetail> {
  const { data: claim, error } = await db.from("claims").select("id,status,point_id,created_at,collection_points(name)")
    .eq("id", claimId).maybeSingle();
  if (error) throwDatabaseError(error);
  if (!claim) throw new ClaimError("NOT_FOUND");
  const point = Array.isArray(claim.collection_points) ? claim.collection_points[0] : claim.collection_points;
  const { data: vision } = await db.from("vision_results").select("source,model_version,decision,reasons,candidates")
    .eq("claim_id", claimId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const candidateIds = Array.isArray(vision?.candidates)
    ? vision.candidates.map((entry) => (entry && typeof entry === "object" && "product_id" in entry ? String((entry as { product_id: unknown }).product_id) : "")).filter(Boolean)
    : [];
  let candidates: Array<{ product_id: string; sku: string; name: string; material_category: string }> = [];
  if (candidateIds.length > 0) {
    const { data: products } = await db.from("products").select("id,sku,name,material_category").in("id", candidateIds);
    const byId = new Map((products ?? []).map((product) => [product.id, product]));
    candidates = candidateIds.flatMap((id) => { const product = byId.get(id); return product ? [{ product_id: product.id, sku: product.sku, name: product.name, material_category: product.material_category }] : []; });
  }
  const reasons = Array.isArray(vision?.reasons) ? vision.reasons.flatMap((reason) => (typeof reason === "string" ? [reason] : [])) : [];
  const evidence = await getClaimEvidence(db, claimId);
  return reviewDetailSchema.parse({
    claim_id: claim.id, status: claim.status, point_id: claim.point_id,
    point_name: point && typeof point === "object" && "name" in point ? point.name : null,
    created_at: claim.created_at,
    latest: vision ? { source: vision.source, model_version: vision.model_version, decision: vision.decision, reasons, candidates } : null,
    evidence,
  });
}
