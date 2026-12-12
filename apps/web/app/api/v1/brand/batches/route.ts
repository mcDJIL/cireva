import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { readBrandQuery } from "@/lib/brand/http";
import { brandBatchesQuery, listBrandBatches } from "@/lib/brand/service";

export const runtime = "nodejs";
export async function GET(request: Request) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("brand");
    return listBrandBatches(db, readBrandQuery(request, brandBatchesQuery));
  });
}
