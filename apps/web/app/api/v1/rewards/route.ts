import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { listRewards } from "@/lib/rewards/service";

export async function GET() {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("consumer");
    return { items: await listRewards(db) };
  });
}
