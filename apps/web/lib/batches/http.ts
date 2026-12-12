import type { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { assertMutationOrigin, readClaimJson } from "@/lib/claims/request";
import { claimIdSchema } from "@/lib/claims/validation";
import { idempotencyKeySchema } from "@/lib/claims/verification";
import { batchListSchema, listBatches } from "./service";

export async function batchId(context: { params: Promise<{ id: string }> }) {
  const parsed = claimIdSchema.safeParse((await context.params).id);
  if (!parsed.success) throw new ClaimError("VALIDATION_ERROR");
  return parsed.data;
}
export function batchMutation<T>(request: Request, role: "partner" | "processor", schema: z.ZodType<T>, action: (db: SupabaseClient<Database>, key: string, input: T) => Promise<unknown>) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession(role);
    assertMutationOrigin(request);
    const key = idempotencyKeySchema.safeParse(request.headers.get("Idempotency-Key"));
    const input = schema.safeParse(await readClaimJson(request));
    if (!key.success || !input.success || new URL(request.url).search) throw new ClaimError("VALIDATION_ERROR");
    return action(db, key.data, input.data);
  });
}
export function batchListResponse(request: Request, role: "partner" | "processor") {
  return claimResponse(async () => {
    const { db } = await requireClaimSession(role);
    const params = new URL(request.url).searchParams;
    const parsed = batchListSchema.safeParse(Object.fromEntries(params));
    if (!parsed.success || [...params.keys()].length !== new Set(params.keys()).size) throw new ClaimError("VALIDATION_ERROR");
    return listBatches(db, role === "partner" ? "PARTNER" : "PROCESSOR", parsed.data);
  });
}
