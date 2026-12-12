import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { assertMutationOrigin, readClaimJson } from "@/lib/claims/request";
import { lookupDropoff, lookupDropoffSchema } from "@/lib/claims/qr";

export async function POST(request: Request) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("partner");
    assertMutationOrigin(request);
    const input = lookupDropoffSchema.safeParse(await readClaimJson(request));
    if (!input.success || new URL(request.url).search) throw new ClaimError("VALIDATION_ERROR");
    return lookupDropoff(db, input.data.token);
  });
}
