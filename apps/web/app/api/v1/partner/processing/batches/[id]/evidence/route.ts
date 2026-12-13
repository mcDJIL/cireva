import { batchId } from "@/lib/batches/http";
import { consumeBatchSlot, uploadRecoveryEvidence } from "@/lib/batches/service";
import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { assertMutationOrigin, readCaptureForm } from "@/lib/claims/request";
import { createRecoveryStorageClient } from "@/lib/supabase/storage-admin";
export function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("processing");
    assertMutationOrigin(request);
    if (new URL(request.url).search) throw new ClaimError("VALIDATION_ERROR");
    await consumeBatchSlot(db, "recovery_upload");
    const id = await batchId(context), form = await readCaptureForm(request);
    return uploadRecoveryEvidence(db, createRecoveryStorageClient(), id, form);
  }, 201);
}
