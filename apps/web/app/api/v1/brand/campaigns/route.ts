import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { readBrandQuery } from "@/lib/brand/http";
import { campaignListQuery, listCampaigns } from "@/lib/brand/finance";

export const runtime = "nodejs";
export async function GET(request: Request) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("brand");
    return listCampaigns(db, readBrandQuery(request, campaignListQuery));
  });
}
