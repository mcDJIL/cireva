import type { VisionCandidate, VisionResult } from "./types.ts";

// Provisional thresholds for the P0 spike. They are deliberately conservative
// because CLIP similarity scores are not calibrated probabilities; any result
// that does not clear both gates goes to manual review instead of auto-suggest.
export const MIN_TOP_SCORE = 0.5;
export const MIN_MARGIN = 0.1;
export const MAX_CANDIDATES = 3;

export type RawScore = {
  productId: string;
  score: number;
};

function normalize(scores: RawScore[]): RawScore[] {
  const best = new Map<string, number>();

  for (const entry of scores) {
    if (!Number.isFinite(entry.score) || entry.score < 0 || entry.score > 1) continue;
    const current = best.get(entry.productId);
    if (current === undefined || entry.score > current) {
      best.set(entry.productId, entry.score);
    }
  }

  return [...best.entries()]
    .map(([productId, score]) => ({ productId, score }))
    .sort((a, b) => b.score - a.score);
}

/**
 * Turns raw model scores into a decision. A SUGGEST result needs a minimum top
 * score and a clear margin; everything else is routed to review. The model
 * never assigns points, rates or physical acceptance.
 */
export function decideFromScores(
  scores: RawScore[],
  meta: { modelVersion: string | null; latencyMs: number | null },
): VisionResult {
  const ranked = normalize(scores);
  const candidates: VisionCandidate[] = ranked.slice(0, MAX_CANDIDATES).map((entry) => ({
    productId: entry.productId,
    score: Math.round(entry.score * 10_000) / 10_000,
    confidence: null,
  }));

  if (candidates.length === 0) {
    return {
      source: "MANUAL_REVIEW",
      decision: "REVIEW",
      modelVersion: meta.modelVersion,
      candidates: [],
      reasons: ["no_candidate"],
      latencyMs: meta.latencyMs,
    };
  }

  const [best, second] = candidates;
  const margin = best.score - (second?.score ?? 0);

  if (best.score < MIN_TOP_SCORE) {
    return {
      source: "VISION_MODEL",
      decision: "REVIEW",
      modelVersion: meta.modelVersion,
      candidates,
      reasons: ["low_confidence"],
      latencyMs: meta.latencyMs,
    };
  }

  if (second && margin < MIN_MARGIN) {
    return {
      source: "VISION_MODEL",
      decision: "REVIEW",
      modelVersion: meta.modelVersion,
      candidates,
      reasons: ["ambiguous_candidate"],
      latencyMs: meta.latencyMs,
    };
  }

  return {
    source: "VISION_MODEL",
    decision: "SUGGEST",
    modelVersion: meta.modelVersion,
    candidates,
    reasons: [],
    latencyMs: meta.latencyMs,
  };
}
