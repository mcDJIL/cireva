import { z } from "zod";
import { decideFromScores } from "./decision.ts";
import type { VisionProvider, VisionResult } from "./types.ts";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MIN_TIMEOUT_MS = 1_000;
export const MAX_TIMEOUT_MS = 20_000;

const responseSchema = z.object({
  modelVersion: z.string().min(1).max(200),
  latencyMs: z.number().nonnegative(),
  scores: z
    .array(
      z.object({
        id: z.uuid(),
        score: z.number().min(0).max(1),
      }),
    )
    .max(50),
});

export type FetchLike = typeof fetch;

export function isLoopbackUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash
      && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  } catch { return false; }
}

function review(reason: string): VisionResult {
  return {
    source: "MANUAL_REVIEW",
    decision: "REVIEW",
    modelVersion: null,
    candidates: [],
    reasons: [reason],
    latencyMs: null,
  };
}

function clampTimeout(value: number | undefined): number {
  if (!Number.isFinite(value)) return MAX_TIMEOUT_MS;
  return Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, Math.round(value as number)));
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

/**
 * Talks to the local vision service only. The service URL is validated as
 * loopback by the caller so images are never sent to a third party.
 */
export function createLocalVisionProvider(options: {
  url: string;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}): VisionProvider {
  const endpoint = `${options.url.replace(/\/+$/, "")}/identify`;
  const defaultTimeout = clampTimeout(options.timeoutMs);
  const fetchImpl = options.fetchImpl ?? fetch;

  return {
    name: "local-clip",
    async identify({ image, catalog, timeoutMs }): Promise<VisionResult> {
      if (!isLoopbackUrl(options.url)) return review("vision_remote_not_approved");
      if (image.length === 0) return review("vision_image_missing");
      if (image.length > MAX_IMAGE_BYTES) return review("vision_image_too_large");
      if (catalog.length === 0) return review("vision_catalog_empty");

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), clampTimeout(timeoutMs ?? defaultTimeout));

      try {
        const response = await fetchImpl(endpoint, {
          method: "POST",
          redirect: "error",
          credentials: "omit",
          cache: "no-store",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            imageBase64: Buffer.from(image).toString("base64"),
            catalog,
          }),
          signal: controller.signal,
        });

        if (!response.ok) return review("vision_http_error");

        const parsed = responseSchema.safeParse(await response.json());
        if (!parsed.success) return review("vision_invalid_response");

        return decideFromScores(
          parsed.data.scores.map((entry) => ({ productId: entry.id, score: entry.score })),
          { modelVersion: parsed.data.modelVersion, latencyMs: parsed.data.latencyMs },
        );
      } catch (error) {
        return review(isAbortError(error) ? "vision_timeout" : "vision_unavailable");
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
