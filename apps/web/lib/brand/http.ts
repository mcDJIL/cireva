import type { z } from "zod";
import { ClaimError } from "../claims/errors.ts";

export function readBrandQuery<T>(request: Request, schema: z.ZodType<T>) {
  const params = new URL(request.url).searchParams;
  const parsed = schema.safeParse(Object.fromEntries(params));
  if (!parsed.success || [...params.keys()].length !== new Set(params.keys()).size) throw new ClaimError("VALIDATION_ERROR");
  return parsed.data;
}
