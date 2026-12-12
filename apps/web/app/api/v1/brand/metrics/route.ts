import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { readBrandQuery } from "@/lib/brand/http";
import { brandMetricsQuery, getBrandMetrics } from "@/lib/brand/service";

export const runtime = "nodejs";
export async function GET(request: Request) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("brand");
    return getBrandMetrics(db, readBrandQuery(request, brandMetricsQuery));
  });
}
