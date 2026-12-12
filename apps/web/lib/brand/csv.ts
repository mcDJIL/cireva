import type { BrandReport } from "./finance.ts";

// Quote every cell and neutralize formulas even after leading whitespace/control characters.
export function csvCell(value: string | number | boolean | null | undefined): string {
  let text = value == null ? "" : String(value);
  if (/^[\s\u0000-\u001f]*[=+\-@]/u.test(text) || /^[\t\r\n]/u.test(text)) text = "'" + text;
  return `"${text.replaceAll('"', '""')}"`;
}
const columns = ["record_type","claim_id","sku","collection_point","accepted_at","material_category","measured_weight_g","claim_status","points_award","consumer_cost_rp","partner_fee_rp","processor_reserved_rp","processor_earned_rp","platform_fee_rp","is_demo","batch_id","cohort_complete","matching_cohort_units","received_weight_g","recovered_weight_g","residual_weight_g"] as const;
export function reportCsv(report: BrandReport): string {
  const rows: Partial<Record<typeof columns[number], string | number | boolean | null>>[] = [
    ...report.claims.map((claim) => ({ record_type: "CLAIM", ...claim })),
    ...report.batches.map((batch) => ({ record_type: "BATCH", ...batch })),
  ];
  return "\uFEFF" + [columns.map(csvCell).join(","), ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(","))].join("\r\n") + "\r\n";
}
