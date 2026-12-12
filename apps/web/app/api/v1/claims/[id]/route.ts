import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { getClaim } from "@/lib/claims/service";
import { claimIdSchema } from "@/lib/claims/validation";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  return claimResponse(async () => {
    const { viewer, db } = await requireClaimSession("consumer");
    const parsed = claimIdSchema.safeParse((await context.params).id);
    if (!parsed.success) throw new ClaimError("VALIDATION_ERROR");
    return getClaim(db, viewer.userId, parsed.data);
  });
}
