import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { readBrandCommand } from "@/lib/brand/http";
import { fundCampaign, fundingInput } from "@/lib/brand/finance";
import { batchId } from "@/lib/batches/http";

export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("brand");
    const id = await batchId(context);
    return readBrandCommand(request, db, fundingInput, (client, key, input) => fundCampaign(client, id, key, input));
  });
}
