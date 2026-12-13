import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { claimIdSchema } from "@/lib/claims/validation";
import { getReviewDetail } from "@/lib/claims/recognition";

export function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("admin");
    const id = claimIdSchema.safeParse((await context.params).id);
    if (!id.success) throw new ClaimError("VALIDATION_ERROR");
    return getReviewDetail(db, id.data);
  });
}