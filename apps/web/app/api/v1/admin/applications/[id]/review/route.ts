import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { assertMutationOrigin, readClaimJson } from "@/lib/claims/request";
import { claimIdSchema } from "@/lib/claims/validation";
import { idempotencyKeySchema } from "@/lib/claims/verification";
import { reviewApplication, reviewApplicationInput } from "@/lib/applications/service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("admin");
    assertMutationOrigin(request);
    const id = claimIdSchema.safeParse((await context.params).id);
    const key = idempotencyKeySchema.safeParse(request.headers.get("Idempotency-Key"));
    const input = reviewApplicationInput.safeParse(await readClaimJson(request));
    if (!id.success || !key.success || !input.success || new URL(request.url).search) throw new ClaimError("VALIDATION_ERROR");
    return reviewApplication(db, id.data, key.data, input.data);
  });
}