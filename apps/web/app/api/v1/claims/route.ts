import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { assertMutationOrigin, readCaptureForm } from "@/lib/claims/request";
import { consumeRequestSlot, createClaim, listClaims } from "@/lib/claims/service";
import { claimListSchema } from "@/lib/claims/validation";
import { createEvidenceStorageClient } from "@/lib/supabase/storage-admin";

export async function POST(request: Request) {
  return claimResponse(async () => {
    const { viewer, db } = await requireClaimSession("consumer");
    assertMutationOrigin(request);
    await consumeRequestSlot(db, "claim_upload");
    const form = await readCaptureForm(request);
    return createClaim(db, createEvidenceStorageClient(), viewer.userId, form);
  }, 201);
}

export async function GET(request: Request) {
  return claimResponse(async () => {
    const { viewer, db } = await requireClaimSession("consumer");
    const params = new URL(request.url).searchParams;
    if ([...params.keys()].length !== new Set(params.keys()).size) throw new ClaimError("VALIDATION_ERROR");
    const filters = claimListSchema.safeParse(Object.fromEntries(params));
    if (!filters.success) throw new ClaimError("VALIDATION_ERROR");
    return listClaims(db, viewer.userId, filters.data);
  });
}
