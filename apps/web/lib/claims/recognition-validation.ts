import { z } from "zod";
import { claimListSchema, CLAIM_STATUSES } from "./validation.ts";

export const emptyIdentifySchema = z.object({}).strict();
export const reviewDecisionSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("APPROVE"), product_id: z.uuid(), reason: z.string().trim().min(1).max(240) }).strict(),
  z.object({ decision: z.literal("REJECT"), reason: z.string().trim().min(1).max(240) }).strict(),
]);
export const reviewListSchema = z.object({ limit: claimListSchema.shape.limit, cursor: claimListSchema.shape.cursor }).strict();

// DISCARDED is not a claim_status: the claim row was deleted server-side after an
// unidentified or uncertain AI outcome, so nothing exists to list or track.
export const RECOGNITION_RECEIPT_STATUSES = ["DISCARDED", ...CLAIM_STATUSES] as const;

export const recognitionReceiptSchema = z.object({
  claim_id: z.uuid(), status: z.enum(RECOGNITION_RECEIPT_STATUSES),
  candidates: z.array(z.object({ product_id: z.uuid(), name: z.string(), material_category: z.string(), confidence: z.null() })),
  source: z.enum(["VISION_MODEL", "MANUAL_REVIEW"]), model_version: z.string().nullable(), reasons: z.array(z.string()),
});
export const identificationStartSchema = z.union([
  z.object({ lease_id: z.uuid(), version: z.number().int().positive() }),
  z.object({ result: recognitionReceiptSchema }),
]);

// Never persist arbitrary provider text. Reviewers may supply a bounded reason separately.
export const SAFE_VISION_REASONS = new Set([
  "no_candidate", "low_confidence", "ambiguous_candidate", "vision_unknown_item",
  "vision_auth_error", "vision_rate_limited", "vision_http_error", "vision_invalid_response",
  "vision_timeout", "vision_unavailable", "vision_base_url_not_allowed", "vision_api_key_missing",
  "vision_model_missing", "vision_provider_not_configured", "vision_remote_not_approved",
  "vision_evidence_unavailable", "vision_invalid_evidence", "vision_catalog_empty",
  "vision_catalog_unavailable", "vision_candidate_ineligible", "manual_capture_requires_review",
]);
