import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { consumeRequestSlot } from "@/lib/claims/service";
import { reviewListSchema } from "@/lib/claims/recognition-validation";
import { listReviews } from "@/lib/claims/recognition";

export async function GET(request: Request) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("reviewer");
    await consumeRequestSlot(db, "review_read");
    const params = new URL(request.url).searchParams;
    const filters = reviewListSchema.safeParse(Object.fromEntries(params));
    if (!filters.success || [...params.keys()].length !== new Set(params.keys()).size) throw new ClaimError("VALIDATION_ERROR");
    return listReviews(db, filters.data);
  });
}
