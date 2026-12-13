import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { ClaimError } from "@/lib/claims/errors";
import { claimIdSchema } from "@/lib/claims/validation";
import { getApplicationEvidence, listApplications, applicationListQuery } from "@/lib/applications/service";

export function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("admin");
    const id = claimIdSchema.safeParse((await context.params).id);
    if (!id.success) throw new ClaimError("VALIDATION_ERROR");
    const page = await listApplications(db, applicationListQuery.parse({ limit: 100 }));
    const row = page.items.find((item) => item.application_id === id.data);
    if (!row || !row.evidence_path) throw new ClaimError("NOT_FOUND");
    return getApplicationEvidence(db, row.evidence_path);
  });
}