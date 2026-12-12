import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { assertMutationOrigin, readClaimJson } from "@/lib/claims/request";
import { claimIdSchema } from "@/lib/claims/validation";
import { confirmClaim, confirmClaimSchema } from "@/lib/claims/qr";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("consumer");
    assertMutationOrigin(request);
    const id = claimIdSchema.safeParse((await context.params).id);
    const input = confirmClaimSchema.safeParse(await readClaimJson(request));
    if (!id.success || !input.success || new URL(request.url).search) throw new ClaimError("VALIDATION_ERROR");
    return confirmClaim(db, id.data, input.data.candidate_id);
  });
}
