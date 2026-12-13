import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { adminClaimQuery, listAdminClaims } from "@/lib/admin/service";

export function GET(request: Request) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("admin");
    const params = new URL(request.url).searchParams;
    const parsed = adminClaimQuery.safeParse(Object.fromEntries(params));
    if (!parsed.success || [...params.keys()].length !== new Set(params.keys()).size) throw new ClaimError("VALIDATION_ERROR");
    return listAdminClaims(db, parsed.data);
  });
}