import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { assertMutationOrigin, readCaptureForm } from "@/lib/claims/request";
import { submitApplication } from "@/lib/applications/service";
import { createApplicationStorageClient } from "@/lib/supabase/storage-admin";

export async function POST(request: Request) {
  return claimResponse(async () => {
    const { viewer, db } = await requireClaimSession("consumer");
    assertMutationOrigin(request);
    if (new URL(request.url).search) throw new ClaimError("VALIDATION_ERROR");
    const form = await readCaptureForm(request);
    return submitApplication(db, createApplicationStorageClient(), viewer.userId, form);
  }, 201);
}