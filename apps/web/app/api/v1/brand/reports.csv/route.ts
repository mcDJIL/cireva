import { randomUUID } from "node:crypto";
import { claimResponse, requireClaimSession } from "@/lib/claims/http";
import { readBrandQuery } from "@/lib/brand/http";
import { brandMetricsQuery } from "@/lib/brand/service";
import { getReport } from "@/lib/brand/finance";
import { reportCsv } from "@/lib/brand/csv";

export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const { db } = await requireClaimSession("brand");
    const input = readBrandQuery(request, brandMetricsQuery);
    const report = await getReport(db, input);
    return new Response(reportCsv(report), { headers: {
      "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="cireva-demo-${input.from.slice(0,10)}-${input.to.slice(0,10)}.csv"`,
      "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Request-Id": randomUUID(), "X-Report-As-Of": report.as_of,
    } });
  } catch (error) {
    return claimResponse(async () => { throw error; });
  }
}
