import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { consumeRequestSlot, getClaimEvidence } from "@/lib/claims/service";
import { claimIdSchema } from "@/lib/claims/validation";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("evidence");
    const parsed = claimIdSchema.safeParse((await context.params).id);
    if (!parsed.success) throw new ClaimError("VALIDATION_ERROR");
    await consumeRequestSlot(db, "evidence_read");
    return getClaimEvidence(db, parsed.data);
  });
}
