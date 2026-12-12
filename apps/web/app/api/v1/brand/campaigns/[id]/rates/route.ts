import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { readBrandQuery, readBrandCommand } from "@/lib/brand/http";
import { appendRate, rateInput, listRates, campaignListQuery } from "@/lib/brand/finance";
import { batchId } from "@/lib/batches/http";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("brand");
    return listRates(db, await batchId(context), readBrandQuery(request, campaignListQuery));
  });
}
export async function POST(request: Request, context: Context) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("brand");
    const id = await batchId(context);
    return readBrandCommand(request, db, rateInput, (client, key, input) => appendRate(client, id, key, input));
  });
}
