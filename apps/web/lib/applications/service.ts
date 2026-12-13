import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../db/types.ts";
import { ClaimError, throwDatabaseError } from "../claims/errors.ts";
import { unwrapClaimRpc } from "../claims/qr.ts";
import { claimListSchema, encodeClaimCursor } from "../claims/validation.ts";
import { MAX_IMAGE_BYTES, normalizeClaimImage } from "../claims/image.ts";
import type { EvidenceStorage } from "../claims/service.ts";

const timestamp = z.iso.datetime({ offset: true });

export const applicationInput = z.object({
  type: z.enum(["BRAND", "PARTNER"]),
  org_name: z.string().trim().min(1).max(120),
  city: z.string().trim().max(80).optional(),
  contact_name: z.string().trim().min(1).max(80),
  contact_phone: z.string().trim().max(40).optional(),
  note: z.string().trim().max(500).optional(),
}).strict();
export type ApplicationInput = z.infer<typeof applicationInput>;

export const applicationReceipt = z.object({ id: z.uuid(), status: z.literal("PENDING"), type: z.enum(["BRAND", "PARTNER"]), is_demo: z.literal(true) }).strict();

export const applicationListQuery = z.object({
  limit: claimListSchema.shape.limit,
  cursor: claimListSchema.shape.cursor,
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
}).strict();

export const reviewApplicationInput = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("APPROVE"), reason: z.string().trim().min(1).max(240) }).strict(),
  z.object({ decision: z.literal("REJECT"), reason: z.string().trim().min(1).max(240) }).strict(),
]);
const reviewReceipt = z.union([
  z.object({ application_id: z.uuid(), status: z.literal("REJECTED"), is_demo: z.literal(true) }).strict(),
  z.object({ application_id: z.uuid(), status: z.literal("APPROVED"), type: z.enum(["BRAND", "PARTNER"]), org_id: z.uuid(),
    default_point_id: z.uuid().nullable(), is_demo: z.literal(true) }).strict(),
]);
export type ReviewReceipt = z.infer<typeof reviewReceipt>;

const applicationRow = z.object({
  application_id: z.uuid(), type: z.enum(["BRAND", "PARTNER"]), org_name: z.string(), city: z.string().nullable(),
  contact_name: z.string(), contact_phone: z.string().nullable(), note: z.string().nullable(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]), review_reason: z.string().nullable(), created_org_id: z.uuid().nullable(),
  created_at: timestamp, reviewed_at: timestamp.nullable(),
  has_evidence: z.boolean(), evidence_path: z.string().nullable(),
  applicant_name: z.string(), applicant_city: z.string().nullable(),
}).strict();
export type ApplicationRow = z.infer<typeof applicationRow>;

type Db = SupabaseClient<Database>;

/**
 * Upload brand-ownership evidence first (server-only, private bucket), then
 * submit the application atomically. Evidence is only required for BRAND; a
 * PARTNER application skips the object entirely.
 */
export async function submitApplication(db: Db, storage: EvidenceStorage, userId: string, form: FormData) {
  const allowed = new Set(["type", "org_name", "city", "contact_name", "contact_phone", "note", "evidence"]);
  for (const key of form.keys()) if (!allowed.has(key)) throw new ClaimError("VALIDATION_ERROR");
  const evidence = form.get("evidence");
  const parsed = applicationInput.safeParse({
    type: form.get("type"),
    org_name: form.get("org_name"),
    city: (form.get("city") as string | null) ?? undefined,
    contact_name: form.get("contact_name"),
    contact_phone: (form.get("contact_phone") as string | null) ?? undefined,
    note: (form.get("note") as string | null) ?? undefined,
  });
  if (!parsed.success) throw new ClaimError("VALIDATION_ERROR");
  const isBrand = parsed.data.type === "BRAND";
  if (isBrand && !(evidence instanceof File)) throw new ClaimError("VALIDATION_ERROR");
  if (!isBrand && evidence instanceof File && evidence.size > 0) throw new ClaimError("VALIDATION_ERROR");

  let evidencePath: string | null = null;
  let evidenceSha: string | null = null;
  if (isBrand && evidence instanceof File) {
    if (evidence.size > MAX_IMAGE_BYTES) throw new ClaimError("PAYLOAD_TOO_LARGE");
    const normalized = await normalizeClaimImage(new Uint8Array(await evidence.arrayBuffer()), evidence.type);
    evidencePath = `${userId}/${randomUUID()}/${normalized.sha256}.webp`;
    evidenceSha = normalized.sha256;
    const uploaded = await storage.upload(evidencePath, normalized.bytes, { contentType: "image/webp", cacheControl: "0", upsert: false });
    if (uploaded.error) throw new ClaimError("SERVICE_UNAVAILABLE");
  }

  const { data, error } = await db.rpc("submit_organization_application", {
    p_type: parsed.data.type, p_org_name: parsed.data.org_name, p_city: parsed.data.city ?? null,
    p_contact_name: parsed.data.contact_name, p_contact_phone: parsed.data.contact_phone ?? null, p_note: parsed.data.note ?? null,
    p_evidence_path: evidencePath, p_evidence_sha256: evidenceSha,
  });
  if (error) {
    // Compensate only definite rejections; retain objects on uncertain commits.
    if (evidencePath && ["VALIDATION_ERROR", "INVALID_IMAGE", "DUPLICATE_REQUEST", "RATE_LIMITED", "FORBIDDEN"].includes(error.message)) {
      try { await storage.remove([evidencePath]); } catch { /* Private orphan; operational cleanup only. */ }
    }
    throwDatabaseError(error);
  }
  return unwrapClaimRpc(data, applicationReceipt);
}

export async function listApplications(db: Db, filters: z.infer<typeof applicationListQuery>) {
  const { data, error } = await db.rpc("list_admin_applications", {
    p_status: filters.status ?? null, p_limit: filters.limit,
    p_before_created_at: filters.cursor?.created_at ?? null, p_before_id: filters.cursor?.id ?? null,
  });
  if (error) throwDatabaseError(error);
  const rows = unwrapClaimRpc(data, z.array(applicationRow).max(101));
  const items = rows.slice(0, filters.limit), last = items.at(-1);
  return { items, next_cursor: rows.length > filters.limit && last ? encodeClaimCursor({ id: last.application_id, created_at: last.created_at }) : null };
}

export async function reviewApplication(db: Db, id: string, key: string, input: z.infer<typeof reviewApplicationInput>) {
  const { data, error } = await db.rpc("review_organization_application", { p_application_id: id, p_decision: input.decision, p_reason: input.reason, p_idempotency_key: key });
  if (error) throwDatabaseError(error);
  return unwrapClaimRpc(data, reviewReceipt);
}

/** Short-lived signed URL for a private brand-evidence object (ADMIN only via RLS/role). */
export async function getApplicationEvidence(db: Db, path: string) {
  const signed = await db.storage.from("org-evidence").createSignedUrl(path, 60);
  if (signed.error || !signed.data?.signedUrl) throw new ClaimError("SERVICE_UNAVAILABLE");
  return { url: signed.data.signedUrl, expires_in: 60 };
}