import type { z } from "zod";
import { ClaimError } from "../claims/errors.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../db/types.ts";
import { assertMutationOrigin, readClaimJson } from "../claims/request.ts";
import { idempotencyKeySchema } from "../claims/verification.ts";

export function readBrandQuery<T>(request: Request, schema: z.ZodType<T>) {
  const params = new URL(request.url).searchParams;
  const parsed = schema.safeParse(Object.fromEntries(params));
  if (!parsed.success || [...params.keys()].length !== new Set(params.keys()).size) throw new ClaimError("VALIDATION_ERROR");
  return parsed.data;
}

export async function readBrandCommand<T>(request: Request, db: SupabaseClient<Database>, schema: z.ZodType<T>, action: (db: SupabaseClient<Database>, key: string, input: T) => Promise<unknown>) {
  assertMutationOrigin(request);
  const key = idempotencyKeySchema.safeParse(request.headers.get("Idempotency-Key"));
  const input = schema.safeParse(await readClaimJson(request));
  if (!key.success || !input.success || new URL(request.url).search) throw new ClaimError("VALIDATION_ERROR");
  return action(db, key.data, input.data);
}
