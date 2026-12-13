"use client";
import { DispatchPanel } from "./dispatch-panel";
import type { BatchStatus } from "@/lib/ui/status";

export function DispatchRow({ batchId, status }: { batchId: string; status: BatchStatus }) {
  return <DispatchPanel batchId={batchId} initialStatus={status} />;
}