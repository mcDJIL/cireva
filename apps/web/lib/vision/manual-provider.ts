import type { VisionProvider, VisionResult } from "./types.ts";

/**
 * Safe fallback: no model is called and the claim must be reviewed manually.
 * This is a real outcome, not a fake success.
 */
export function createManualVisionProvider(reason: string): VisionProvider {
  return {
    name: "manual-review",
    async identify(): Promise<VisionResult> {
      return {
        source: "MANUAL_REVIEW",
        decision: "REVIEW",
        modelVersion: null,
        candidates: [],
        reasons: [reason],
        latencyMs: null,
      };
    },
  };
}
