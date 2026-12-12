import { Badge } from "./card";
import { CLAIM_LABELS, BATCH_LABELS, type ClaimStatus, type BatchStatus } from "@/lib/ui/status";

export function StatusChip(props: { kind?: "claim"; status: ClaimStatus } | { kind: "batch"; status: BatchStatus }) {
 const item = props.kind === "batch" ? BATCH_LABELS[props.status] : CLAIM_LABELS[props.status];
 return <Badge tone={item.tone}>{item.label}</Badge>;
}
