import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { readBrandQuery } from "@/lib/brand/http";
import { getBrandBatch } from "@/lib/brand/service";
import { batchId } from "@/lib/batches/http";
import { z } from "zod";

export const runtime = "nodejs";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return claimResponse(async () => {
    const { db } = await requireClaimSession("brand");
    readBrandQuery(request, z.object({}).strict());
    return getBrandBatch(db, await batchId(context));
  });
}
