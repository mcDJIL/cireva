import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { listRedemptions } from "@/lib/rewards/service";

export async function GET() {
  return claimResponse(async () => {
    const { viewer, db } = await requireClaimSession("consumer");
    return { items: await listRedemptions(db, viewer.userId) };
  });
}
