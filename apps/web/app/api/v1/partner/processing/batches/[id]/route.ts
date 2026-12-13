import { batchId } from "@/lib/batches/http";
import { getBatchWithEvidence } from "@/lib/batches/service";
import { claimResponse, requireClaimSession } from "@/lib/claims/http";
export function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  return claimResponse(async () => { const { db } = await requireClaimSession("processing"); return getBatchWithEvidence(db, await batchId(context)); });
}
