"use client";
import { ProcessingPanel } from "./processing-panel";
import type { BatchStatus } from "@/lib/ui/status";

export function ProcessingRow({ batchId, status }: { batchId: string; status: BatchStatus }) {
  return <ProcessingPanel batchId={batchId} initialStatus={status} />;
}