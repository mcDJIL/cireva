import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { assertMutationOrigin, readClaimJson } from "@/lib/claims/request";
import { rewardIdSchema, redemptionKeySchema, emptyRedeemSchema, redeemReward } from "@/lib/rewards/service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("consumer");
    assertMutationOrigin(request);
    const id = rewardIdSchema.safeParse((await context.params).id);
    const key = redemptionKeySchema.safeParse(request.headers.get("idempotency-key") ?? "");
    const body = emptyRedeemSchema.safeParse(await readClaimJson(request));
    if (!id.success || !key.success || !body.success || new URL(request.url).search) throw new ClaimError("VALIDATION_ERROR");
    return redeemReward(db, id.data, key.data);
  }, 201);
}
