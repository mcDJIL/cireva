import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { getWallet } from "@/lib/rewards/service";

export async function GET() {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("consumer");
    return getWallet(db);
  });
}
