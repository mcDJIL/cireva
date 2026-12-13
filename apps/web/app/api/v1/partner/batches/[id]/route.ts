import { batchId } from "@/lib/batches/http";
import { getPartnerBatch } from "@/lib/partner/service";
import { claimResponse, requireClaimSession } from "@/lib/claims/http";

export function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("partner");
    return getPartnerBatch(db, await batchId(context));
  });
}