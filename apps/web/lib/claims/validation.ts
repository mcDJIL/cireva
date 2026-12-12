import { z } from "zod";

export const CLAIM_STATUSES = [
  "SCANNED", "AWAITING_CONFIRMATION", "REVIEW_REQUIRED", "READY_FOR_DROPOFF",
  "COLLECTED", "IN_TRANSIT", "RECEIVED_BY_PROCESSOR", "PROCESSING_COMPLETED",
  "RECOVERED", "NOT_RECOVERED", "REJECTED", "EXPIRED",
] as const;

export const claimIdSchema = z.uuid();
export const captureSchema = z.object({
  point_id: z.uuid(),
  capture_source: z.enum(["CAMERA", "MANUAL_REVIEW"]),
}).strict();

const cursorSchema = z.object({
  created_at: z.iso.datetime({ offset: true }),
  id: z.uuid(),
}).strict();

export function encodeClaimCursor(value: z.infer<typeof cursorSchema>): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export const claimListSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(CLAIM_STATUSES).optional(),
  from: z.iso.date().transform((date) => `${date}T00:00:00+07:00`).optional(),
  to: z.iso.date().transform((date) => `${date}T00:00:00+07:00`).optional(),
  cursor: z.string().max(512).transform((value, ctx) => {
    try {
      return cursorSchema.parse(JSON.parse(Buffer.from(value, "base64url").toString("utf8")));
    } catch {
      ctx.addIssue({ code: "custom", message: "Invalid cursor" });
      return z.NEVER;
    }
  }).optional(),
}).strict().refine((value) => !value.from || !value.to || Date.parse(value.from) < Date.parse(value.to));

export const createdClaimSchema = z.object({
  id: z.uuid(),
  status: z.literal("SCANNED"),
  image_id: z.uuid(),
  is_demo: z.literal(true),
});
