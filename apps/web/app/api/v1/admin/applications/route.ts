import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { applicationListQuery, listApplications } from "@/lib/applications/service";

export function GET(request: Request) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("admin");
    const params = new URL(request.url).searchParams;
    const parsed = applicationListQuery.safeParse(Object.fromEntries(params));
    if (!parsed.success || [...params.keys()].length !== new Set(params.keys()).size) throw new ClaimError("VALIDATION_ERROR");
    return listApplications(db, parsed.data);
  });
}