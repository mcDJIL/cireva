import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { assertMutationOrigin, readClaimJson } from "@/lib/claims/request";
import { claimIdSchema } from "@/lib/claims/validation";
import { reviewDecisionSchema } from "@/lib/claims/recognition-validation";
import { reviewClaim } from "@/lib/claims/recognition";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("reviewer");
    assertMutationOrigin(request);
    const id = claimIdSchema.safeParse((await context.params).id);
    const input = reviewDecisionSchema.safeParse(await readClaimJson(request));
    if (!id.success || !input.success) throw new ClaimError("VALIDATION_ERROR");
    return reviewClaim(db, id.data, input.data);
  });
}
