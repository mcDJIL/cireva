import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { assertMutationOrigin, readClaimJson } from "@/lib/claims/request";
import { claimIdSchema } from "@/lib/claims/validation";
import { emptyIdentifySchema } from "@/lib/claims/recognition-validation";
import { identifyClaim } from "@/lib/claims/recognition";
import { createRecognitionAdminClient } from "@/lib/supabase/storage-admin";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return claimResponse(async () => {
    const { viewer, db } = await requireClaimSession("consumer");
    assertMutationOrigin(request);
    const id = claimIdSchema.safeParse((await context.params).id);
    if (!id.success || !emptyIdentifySchema.safeParse(await readClaimJson(request)).success) throw new ClaimError("VALIDATION_ERROR");
    return identifyClaim(db, createRecognitionAdminClient(), viewer.userId, id.data);
  });
}
